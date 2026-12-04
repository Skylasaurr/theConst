export const nextNumber = (values, pattern) =>
  values.reduce(
    (max, value) => Math.max(max, Number(String(value).match(pattern)?.[1] ?? 0)),
    0,
  ) + 1

export const cloneRows = (rows) => rows.map((row) => ({ ...row }))
