type DateTimeProps = {
  date: string | Date
  showDate?: boolean
  showTime?: boolean
  locale?: string
}

export default function DateTime({
  date,
  showDate = true,
  showTime = true,
  locale = "en-US",
}: DateTimeProps) {
  const dateValue = typeof date === "string" ? new Date(date) : date

  const options: Intl.DateTimeFormatOptions = {
    ...(showDate
      ? { year: "numeric", month: "short", day: "numeric" }
      : {}),
    ...(showTime
      ? { hour: "2-digit", minute: "2-digit" }
      : {}),
    hour12: false,
  }

  return (
    <time dateTime={dateValue?.toISOString()}>
      {dateValue?.toLocaleString(locale, options)}
    </time>
  )
}
