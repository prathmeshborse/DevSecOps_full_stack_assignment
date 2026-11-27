// Tabs.jsx - a row of tab buttons. The page keeps track of which tab is active.
// Props: tabs = [{ key, label, count? }], active = key of the open tab, onChange = function(key)
export default function Tabs({ tabs, active, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button
          key={t.key}
          type="button"
          className={"tab" + (active === t.key ? " tab-active" : "")}
          onClick={() => onChange(t.key)}
        >
          {t.label}
          {t.count !== undefined && <span className="tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
