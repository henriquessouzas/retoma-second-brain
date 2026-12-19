/** Fuso das datas mostradas às pessoas. O banco continua guardando em UTC. */
const TIME_ZONE = "America/Sao_Paulo";

const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const timeFormat = new Intl.DateTimeFormat("pt-BR", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Dia no formato AAAA-MM-DD, que ordena certo em nomes de arquivo. */
export const localDay = (date: Date): string => dayFormat.format(date);

export const localDateTime = (date: Date): string =>
  `${localDay(date)} ${timeFormat.format(date)} (horário de Brasília)`;
