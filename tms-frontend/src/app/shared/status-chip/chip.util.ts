/**
 * Превращает значение enum'а (`IN_PROGRESS`, `CRITICAL`, …) в класс
 * статус-чипа из `src/styles.scss`: `chip chip-in-progress`.
 *
 * Неизвестное значение получает только базовый класс — чип остаётся
 * нейтральным, но текст всё равно виден.
 */
export function chipClass(value: string | null | undefined): string {
  if (!value) return 'chip';
  const modifier = value.toLowerCase().replace(/_/g, '-');
  return `chip chip-${modifier}`;
}
