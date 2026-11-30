import { initialAttendance } from '../data/accounts'
import { isoDate } from '../utils/format'

const STORAGE_KEY = 'impig_attendance_v1'

export const emptyAttendance = (employees) =>
  Object.fromEntries(employees.map((e) => [e.id, { timeIn: null, timeOut: null }]))

export const defaultAttendance = () => structuredClone(initialAttendance)

export const timeLabel = () =>
  new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })

export const loadAttendance = (employees) => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved)
      if (parsed.date === isoDate() && parsed.attendance) return parsed.attendance
    }
  } catch (error) {
    console.error('Could not load attendance:', error)
  }
  return emptyAttendance(employees)
}

export const saveAttendance = (attendance) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ date: isoDate(), attendance }))
  } catch (error) {
    console.error('Could not save attendance:', error)
  }
}
