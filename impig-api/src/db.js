import mysql from "mysql2/promise";
import "dotenv/config";
import { sslOptionsFor } from "./dbConfig.js";

const host = process.env.DB_HOST;

export const pool = mysql.createPool({
  host,
  port: Number(process.env.DB_PORT ?? 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: sslOptionsFor(host),
  connectionLimit: 10,
  decimalNumbers: true,
  dateStrings: true,
  timezone: "+08:00",
});

pool.on("connection", (connection) => {
  connection.query("SET time_zone = '+08:00'", (error) => {
    if (!error) return;
    console.error("Could not set database session time zone to +08:00:", error);
    connection.destroy();
  });
});

export async function withTransaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (error) {
    try {
      await conn.rollback();
    } catch (rollbackError) {
      console.error("Could not roll back database transaction:", rollbackError);
    }
    throw error;
  } finally {
    conn.release();
  }
}
