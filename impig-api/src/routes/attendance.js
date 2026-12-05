import { Router } from "express";
import { pool, withTransaction } from "../db.js";
import { HttpError, route } from "../errors.js";
import { owner } from "../middleware/roles.js";
import { dateOnly, positiveInt, text } from "../lib/validators.js";
import { displayTime } from "../lib/shapes.js";
import { validateClockIn } from "../services/attendanceValidation.js";

const router = Router();

router.get("/attendance/history", owner, route(async(req,res)=>{
  const employeeId=positiveInt(req.query.employeeId,"Employee ID");
  const from=dateOnly(req.query.from), to=dateOnly(req.query.to);
  if(to<from || (new Date(`${to}T00:00:00Z`)-new Date(`${from}T00:00:00Z`))/86400000>6) throw new HttpError(400,"Attendance range must be no more than seven days.");
  const [records]=await pool.query("SELECT attendance_date,session,time_in,time_out FROM attendance WHERE employee_id=? AND attendance_date BETWEEN ? AND ? ORDER BY attendance_date,session",[employeeId,from,to]);
  const grouped=new Map();
  for(const row of records){
    const date=String(row.attendance_date).slice(0,10);
    const record=grouped.get(date)??{date,am:{timeIn:null,timeOut:null},pm:{timeIn:null,timeOut:null}};
    record[row.session.toLowerCase()]={timeIn:displayTime(row.time_in),timeOut:displayTime(row.time_out)};
    grouped.set(date,record);
  }
  res.json([...grouped.values()]);
}));
router.post("/calendar-classifications", owner, route(async(req,res)=>{
  const date=dateOnly(req.body.date);
  const categoryId=positiveInt(req.body.categoryId,"Day category");
  const description=String(req.body.description??"").trim().slice(0,255)||null;
  const [[category]]=await pool.query("SELECT category_id,category_name FROM day_categories WHERE category_id=?",[categoryId]);
  if(!category) throw new HttpError(400,"Choose an existing day category.");
  await pool.query(
    "INSERT INTO calendar_day_classifications (classification_date,category_id,description) VALUES (?,?,?) ON DUPLICATE KEY UPDATE category_id=VALUES(category_id),description=VALUES(description)",
    [date,categoryId,description],
  );
  res.json({date,categoryId,category:category.category_name,description:description??""});
}));
router.post("/attendance/:id", owner, route(async(req,res)=>{
  const employeeId=positiveInt(req.params.id,"Employee ID"), action=req.body.action;
  const session=String(req.body.session??"AM").toUpperCase();
  if(!["AM","PM"].includes(session)) throw new HttpError(400,"Attendance session must be AM or PM.");
  if(!["in","out"].includes(action)) throw new HttpError(400,"Attendance action is invalid.");
  const record=await withTransaction(async(conn)=>{
    const [[emp]]=await conn.query("SELECT employee_id FROM employee_info WHERE employee_id=? AND employment_status='Active'",[employeeId]);
    if(!emp) throw new HttpError(404,"Employee not found.");
    const [[existing]]=await conn.query("SELECT * FROM attendance WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=? FOR UPDATE",[employeeId,session]);
    if(action==="in"&&existing?.time_in) throw new HttpError(409,"Employee has already timed in today.");
    if(action==="out"&&(!existing?.time_in||existing?.time_out)) throw new HttpError(409,"Employee cannot time out at this time.");
    const [[category]]=await conn.query("SELECT category_id FROM attendance_category WHERE category_name='Present' LIMIT 1");
    if(!category) throw new HttpError(500,"Attendance categories are not configured.");
    if(action==="in") {
      const [[clock]]=await conn.query("SELECT TIME_FORMAT(CURRENT_TIME(),'%H:%i:%s') AS nowTime");
      const timeIn=validateClockIn(session,clock.nowTime);
      if(!timeIn) throw new HttpError(400,`The ${session} shift has ended; a new clock-in is not allowed.`);
      await conn.query("INSERT INTO attendance (employee_id,category_id,attendance_date,session,time_in) VALUES (?,?,CURRENT_DATE(),?,?)",[employeeId,category.category_id,session,timeIn]);
    }
    else await conn.query("UPDATE attendance SET time_out=CURRENT_TIME() WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=? AND time_out IS NULL",[employeeId,session]);
    const [[row]]=await conn.query("SELECT time_in,time_out FROM attendance WHERE employee_id=? AND attendance_date=CURRENT_DATE() AND session=?",[employeeId,session]); return {session,timeIn:displayTime(row.time_in),timeOut:displayTime(row.time_out)};
  });
  res.json(record);
}));
router.patch("/attendance/:id/:session", owner, route(async(req,res)=>{
  const employeeId=positiveInt(req.params.id,"Employee ID");
  const session=String(req.params.session).toUpperCase();
  if(!["AM","PM"].includes(session)) throw new HttpError(400,"Attendance session must be AM or PM.");
  const date=dateOnly(req.body.date);
  const reason=text(req.body.reason,"Correction reason",255);
  const parseTime=(value,label)=>{
    if(value===null||value==="") return null;
    const match=/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(String(value));
    if(!match) throw new HttpError(400,`${label} must be a valid 24-hour time.`);
    return `${match[1]}:${match[2]}:${match[3]??"00"}`;
  };
  const rawTimeIn=parseTime(req.body.timeIn,"Time in");
  const timeIn=rawTimeIn ? validateClockIn(session,rawTimeIn) : null;
  if(rawTimeIn&&!timeIn) throw new HttpError(400,`The ${session} shift has ended; a new clock-in is not allowed.`);
  const timeOut=parseTime(req.body.timeOut,"Time out");
  if(timeOut&&!timeIn) throw new HttpError(400,"A time in is required when a time out is set.");
  if(timeIn&&timeOut&&timeOut<=timeIn) throw new HttpError(400,"Time out must be later than time in.");
  const result=await withTransaction(async(conn)=>{
    const [[existing]]=await conn.query(
      "SELECT attendance_id,category_id,time_in,time_out FROM attendance WHERE employee_id=? AND attendance_date=? AND session=? FOR UPDATE",
      [employeeId,date,session],
    );
    if(existing){
      await conn.query(
        "INSERT INTO attendance_correction_audit (attendance_id,corrected_by,original_time_in,original_time_out,corrected_time_in,corrected_time_out,reason) VALUES (?,?,?,?,?,?,?)",
        [existing.attendance_id,req.user.userId,existing.time_in,existing.time_out,timeIn,timeOut,reason],
      );
      await conn.query("UPDATE attendance SET time_in=?,time_out=? WHERE attendance_id=?",[timeIn,timeOut,existing.attendance_id]);
      return existing.attendance_id;
    }
    if(!timeIn) throw new HttpError(400,"A time in is required to create an attendance record.");
    const [[category]]=await conn.query("SELECT category_id FROM attendance_category WHERE category_name='Present' LIMIT 1");
    if(!category) throw new HttpError(500,"Attendance categories are not configured.");
    const [inserted]=await conn.query(
      "INSERT INTO attendance (employee_id,category_id,attendance_date,session,time_in,time_out) VALUES (?,?,?,?,?,?)",
      [employeeId,category.category_id,date,session,timeIn,timeOut],
    );
    await conn.query(
      "INSERT INTO attendance_correction_audit (attendance_id,corrected_by,original_time_in,original_time_out,corrected_time_in,corrected_time_out,reason) VALUES (?,?,NULL,NULL,?,?,?)",
      [inserted.insertId,req.user.userId,timeIn,timeOut,reason],
    );
    return inserted.insertId;
  });
  res.json({ok:true,attendanceId:result});
}));

export default router;
