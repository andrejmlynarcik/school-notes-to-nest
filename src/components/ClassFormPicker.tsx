import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { knownClassFormsQuery } from "@/lib/data";
import { normalizeClassForm, normalizeForm } from "@/lib/forms";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const NEW = "__new__";

/**
 * Picks a class such as "4R" for the chosen year group: classes other parents already use in that
 * year, or a new one typed in. Calls onChange with the normalised class, or null while unfinished.
 */
export function ClassFormPicker({
  id,
  year,
  value,
  onChange,
}: {
  id: string;
  year: string | null;
  value: string | null;
  onChange: (v: string | null) => void;
}) {
  const { data: known = [] } = useQuery(knownClassFormsQuery);
  const digit = normalizeForm(year)?.slice(-1) ?? null;
  const options = [...new Set([...known, ...(value ? [value] : [])])]
    .filter((f) => digit && f.startsWith(digit))
    .sort();
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const showInput = typing || options.length === 0;

  if (!digit) {
    return <p className="text-sm text-muted-foreground">Pick the year group first.</p>;
  }
  return (
    <div className="space-y-2">
      {options.length > 0 && (
        <Select
          value={typing ? NEW : (value ?? "")}
          onValueChange={(v) => {
            if (v === NEW) {
              setTyping(true);
              onChange(normalizeClassForm(draft));
            } else {
              setTyping(false);
              onChange(v);
            }
          }}
        >
          <SelectTrigger id={id}>
            <SelectValue placeholder="Choose a class" />
          </SelectTrigger>
          <SelectContent>
            {options.map((f) => (
              <SelectItem key={f} value={f}>
                {f}
              </SelectItem>
            ))}
            <SelectItem value={NEW}>Another class…</SelectItem>
          </SelectContent>
        </Select>
      )}
      {showInput && (
        <div className="space-y-1">
          <Input
            id={options.length === 0 ? id : `${id}-new`}
            value={draft}
            placeholder={`For example ${digit}R`}
            maxLength={5}
            onChange={(e) => {
              setDraft(e.target.value);
              const f = normalizeClassForm(e.target.value);
              onChange(f && f.startsWith(digit) ? f : null);
            }}
          />
          <p className="text-xs text-muted-foreground">
            The class name the school uses: the year number and the class letters, such as {digit}R.
          </p>
        </div>
      )}
    </div>
  );
}
