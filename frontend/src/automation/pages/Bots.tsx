import type { CSSProperties } from "react";
import type { BotRow } from "../shared/api.ts";
import { silk } from "../cloth.tsx";
import { FlowPage } from "./FlowPage.tsx";

const STARTS_ON = { exact: "When a party taps or writes", contains: "When a message has the word", firstOfDay: "When a party writes for the first time that day" };
const rowsOf = (bot: BotRow) => (bot.match === "firstOfDay" ? [] : bot.starts);

export const BotsPage = () => (
  <FlowPage<BotRow> kind="bot" title="Chatbots" add="New chatbot" about="A bot answers when a party taps a button or writes certain words." ifDeleted="Parties will stop getting its replies."
    colours={(b) => (b.match === "firstOfDay" ? [silk(0)] : b.starts.map((_, i) => silk(i)))} search={(b) => b.starts.flat().join(" ")}
    sample={(b) => <StartWords bot={b} />}
    starts={[["welcome", "Welcome desk", "Answers Hi with a menu: new work, running order, complaint or your team. Then it gives the chat to the team"], ["empty", "An empty drawing", "You add every box yourself"], ["complaints", "Complaint desk", "Asks area, machine, problem and photo, gives a number and tells the team"]]} />
);

function StartWords({ bot }: { bot: BotRow }) {
  const rows = rowsOf(bot);
  return (
    <>
      <p className="muted small">{STARTS_ON[bot.match]}{rows.length > 0 && ":"}</p>
      {rows.length > 0 && (
        <ul className="sample-words">
          {rows.slice(0, 5).map((words, i) => <li key={i} style={{ "--colour": silk(i) } as CSSProperties}><span className="dyed" />{words.join(", ") || <em>no words yet</em>}</li>)}
          {rows.length > 5 && <li>and {rows.length - 5} more</li>}
        </ul>
      )}
    </>
  );
}
