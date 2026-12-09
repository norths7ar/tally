/** Salary shorthand: monthly range in K, optionally followed by annual payments. */
export function normalizeSalary(input: string): string {
  const value = input.normalize("NFKC").trim();
  if (!value) return "";
  const match =
    /^(\d+(?:\.\d+)?)\s*k?\s*[-–—]\s*(\d+(?:\.\d+)?)\s*k?\s*(?:(?:\*|×|·)\s*(\d+)\s*薪?)?$/i.exec(
      value,
    );
  if (!match) throw new Error("薪资请填写如 15-20*14、15-20k 或 15-20。");
  const lower = Number(match[1]);
  const upper = Number(match[2]);
  const payments = match[3] === undefined ? undefined : Number(match[3]);
  if (lower <= 0 || upper < lower || payments === 0)
    throw new Error("薪资范围需大于零且从低到高，薪数需大于零。");
  return `${lower}-${upper}k${payments === undefined ? "" : `·${payments}薪`}`;
}
