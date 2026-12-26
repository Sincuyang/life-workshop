export function monthCells(month: string) {
  const [year, number] = month.split("-").map(Number);
  const offset = new Date(year, number - 1, 1).getDay();
  const count = new Date(year, number, 0).getDate();
  return Array.from({ length: Math.ceil((offset + count) / 7) * 7 }, (_, i) => {
    const day = i + 1 - offset;
    return day > 0 && day <= count ? month + "-" + String(day).padStart(2, "0") : "";
  });
}

export function adjacentMonth(month: string, delta: number) {
  const [year, number] = month.split("-").map(Number);
  const next = new Date(year, number - 1 + delta, 1);
  return next.getFullYear() < 2000 || next.getFullYear() > 2100 ? month :
    next.getFullYear() + "-" + String(next.getMonth() + 1).padStart(2, "0");
}
