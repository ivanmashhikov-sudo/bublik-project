import type { ModifierGroup, SelectedModifier } from "@/lib/types";

interface Props {
  group: ModifierGroup;
  selected: SelectedModifier[];
  onChange: (mods: SelectedModifier[]) => void;
  basePrice: number;
}

export function ModifierSelector({ group, selected, onChange, basePrice }: Props) {
  if (group.type === "radio") {
    const selectedName = selected[0]?.optionName || group.options.find((o) => o.is_default)?.name || group.options[0]?.name;

    return (
      <div>
        <p className="text-sm font-medium text-foreground mb-1.5">{group.name}</p>
        <div className="flex flex-wrap gap-2">
          {group.options.map((opt) => {
            const isActive = opt.name === selectedName;
            const displayPrice = opt.price_adjustment > 0 ? opt.price_adjustment : basePrice;
            return (
              <button
                key={opt.id}
                onClick={() =>
                  onChange([{ groupName: group.name, optionName: opt.name, priceAdjustment: opt.price_adjustment }])
                }
                className={`rounded-full px-3 py-1.5 text-sm transition-colors ${
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:bg-muted/70"
                }`}
              >
                {opt.name}{opt.price_adjustment > 0 ? ` — ${Number(opt.price_adjustment)} ₽` : ""}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Checkbox type
  return (
    <div>
      <p className="text-sm font-medium text-foreground mb-1.5">{group.name}</p>
      <div className="space-y-1.5">
        {group.options.map((opt) => {
          const isChecked = selected.some((s) => s.optionName === opt.name);
          return (
            <label key={opt.id} className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => {
                  if (isChecked) {
                    onChange(selected.filter((s) => s.optionName !== opt.name));
                  } else {
                    onChange([...selected, { groupName: group.name, optionName: opt.name, priceAdjustment: opt.price_adjustment }]);
                  }
                }}
                className="rounded border-border text-primary focus:ring-primary"
              />
              <span className="text-foreground">{opt.name}</span>
              {opt.price_adjustment > 0 && (
                <span className="text-muted-foreground">+{Number(opt.price_adjustment)} ₽</span>
              )}
            </label>
          );
        })}
      </div>
    </div>
  );
}
