import { useEffect, useState } from "react";
import { backendUrl } from "../hooks/backendUrl";

export function PersonaSelector({ value, onChange, apiBase }) {
  const [personas, setPersonas] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`${backendUrl(apiBase)}/v1/personas`)
      .then((r) => r.json())
      .then((data) => {
        setPersonas(data);
        if (data.length > 0 && !value) onChange(data[0]);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <span className="persona-loading">Loading personas…</span>;

  return (
    <div className="persona-selector">
      <label htmlFor="persona-select">Persona</label>
      <select
        id="persona-select"
        value={value?.id ?? ""}
        onChange={(e) => {
          const p = personas.find((p) => p.id === e.target.value);
          if (p) onChange(p);
        }}
      >
        {personas.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} — {p.specialty}
          </option>
        ))}
      </select>
      {value && (
        <p className="persona-mood">
          <em>{value.mood}</em>
        </p>
      )}
    </div>
  );
}
