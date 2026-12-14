import type { Lang } from "@/lib/use-lang";
import { copy } from "./copy";
import s from "./sections.module.css";

export function RuleTable({ lang }: { lang: Lang }) {
  const t = copy[lang].rules;
  return (
    <table className={s.table}>
      <thead>
        <tr>
          {t.cols.map((c) => (
            <th key={c}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {t.rows.map(([water, days, pays]) => (
          <tr key={water}>
            <td>
              <b>{water}</b>
            </td>
            <td>{days}</td>
            <td>{pays}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
