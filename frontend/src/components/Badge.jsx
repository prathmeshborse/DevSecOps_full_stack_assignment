// Badge.jsx - small coloured label for statuses like "open" or "processed".
import { label } from "../utils.js";

export default function Badge({ value }) {
  return <span className={"badge badge-" + value}>{label(value)}</span>;
}
