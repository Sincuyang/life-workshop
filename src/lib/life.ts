export const lifeTypes = {
  love: "找女朋友", marriage: "结婚", house: "买房", job: "找工作", resign: "辞职", custom: "自定义"
} as const;
export type LifeKind = keyof typeof lifeTypes;
export type AgeSpan = { age:number; start:string; end:string };

function birthdayIn(year:number, birthday:string) {
  const suffix = birthday.slice(4);
  const leap = year%4 === 0 && (year%100 !== 0 || year%400 === 0);
  return year + (suffix === "-02-29" && !leap ? "-02-28" : suffix);
}

export function agesFor(birthday:string, today:string): AgeSpan[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday) || birthday < "1900-01-01" || birthday > today) return [];
  const date = new Date(birthday + "T00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== birthday) return [];
  const year = date.getUTCFullYear();
  const result:AgeSpan[] = [];
  for(let i=year; i<=Number(today.slice(0,4)); i++) {
    const start = birthdayIn(i,birthday);
    if(start > today) break;
    const end = new Date(Date.parse(birthdayIn(i+1,birthday)+"T00:00Z")-86400000).toISOString().slice(0,10);
    result.push({age:i-year,start,end});
  }
  return result.reverse();
}
