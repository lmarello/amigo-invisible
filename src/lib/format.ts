// La fecha no tiene hora: se formatea en UTC para que no se corra un día.
const asDate = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);

export const formatDate = (isoDate: string) =>
  new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "long", timeZone: "UTC" }).format(
    asDate(isoDate),
  );

export const formatShortDate = (isoDate: string) => {
  const date = asDate(isoDate);
  return `${date.getUTCDate()}/${date.getUTCMonth() + 1}`;
};

export const formatBudget = (budget: number) =>
  `$${String(budget).replace(/\B(?=(\d{3})+$)/g, ".")}`;
