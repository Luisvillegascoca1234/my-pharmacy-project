import { useMemo, useState } from "react";
import { ArrowRight, CircleCheck, ClipboardList, Search, Settings2, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { StockPlanningProduct } from "@/modules/stock-planning";
import { decisionLabels, purchaseDecision, quantity, type Decision } from "./purchase-decision";

const states = [
  { id: "buy", icon: ShoppingCart, color: "text-red-700 dark:text-red-300" },
  { id: "review", icon: ClipboardList, color: "text-amber-700 dark:text-amber-300" },
  { id: "enough", icon: CircleCheck, color: "text-emerald-700 dark:text-emerald-300" }
] as const;

type Props = {
  products: StockPlanningProduct[];
  outdated?: Set<string>;
  initialSearch?: string;
  onAnalyze: (product: StockPlanningProduct) => void;
  onEdit: (product: StockPlanningProduct) => void;
};

export function ReplenishmentTable({ products, outdated, initialSearch, onAnalyze, onEdit }: Props) {
  const [filter, setFilter] = useState<Decision | null>(null);
  const [search, setSearch] = useState(initialSearch ?? "");
  const [supplier, setSupplier] = useState("");
  const suppliers = useMemo(() => [...new Map(products.map(p => [p.supplierId, p.supplierName]))]
    .sort((a, b) => a[1].localeCompare(b[1], "es")), [products]);
  const rows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return products.filter(p => (!supplier || supplier === p.supplierId) &&
      [p.commercialName, p.internalCode, p.supplierName].some(text => text.toLocaleLowerCase().includes(query)))
      .map(product => ({ product, ...purchaseDecision(product, outdated?.has(product.productId)) }))
      .sort((a, b) => Number(b.product.risks?.includes("critical_stockout") ?? false) -
        Number(a.product.risks?.includes("critical_stockout") ?? false) ||
        Number(a.decision === "enough") - Number(b.decision === "enough") ||
        Number(b.decision === "buy") - Number(a.decision === "buy") ||
        a.product.commercialName.localeCompare(b.product.commercialName, "es"));
  }, [products, search, supplier, outdated]);
  const visible = rows.filter(row => !filter || row.decision === filter);

  return (
    <div className="grid gap-4 p-4">
      <div className="grid grid-cols-3 gap-2">
        {states.map(({ id, icon: Icon, color }) => (
          <Button key={id} type="button" variant="outline" aria-pressed={filter === id}
            className="h-auto flex-col gap-1 p-2 aria-pressed:border-primary aria-pressed:bg-muted sm:flex-row sm:gap-3 sm:py-4"
            onClick={() => setFilter(filter === id ? null : id)}>
            <Icon className={color} aria-hidden="true" />
            <span className="text-xs sm:text-sm">{decisionLabels[id]}</span>
            <span className="text-lg font-semibold tabular-nums">{rows.filter(row => row.decision === id).length}</span>
          </Button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_minmax(12rem,30%)_auto]">
        <div className="relative">
          <Search aria-hidden="true" className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input aria-label="Buscar medicamento" className="pl-9" placeholder="Nombre, código o proveedor" value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <NativeSelect aria-label="Proveedor" value={supplier} onChange={e => setSupplier(e.target.value)}>
          <NativeSelectOption value="">Todos los proveedores</NativeSelectOption>
          {suppliers.map(([id, name]) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
        </NativeSelect>
        <Button variant="ghost" type="button" onClick={() => { setSearch(""); setSupplier(""); setFilter(null); }}>Ver todos</Button>
      </div>
      <div>
        <div className="hidden grid-cols-[2fr_1fr_1fr_1.3fr_2.5rem] gap-4 border-b px-2 pb-3 text-xs font-medium text-muted-foreground md:grid">
          <span>Medicamento</span><span>Disponibles útiles</span><span>Venta prevista</span><span>Decisión</span>
        </div>
        {!visible.length && <p className="py-6 text-center text-sm">Sin coincidencias. Prueba con otro filtro.</p>}
        {visible.map(({ product, decision, order, shortage, forecast, reasons }) => {
          const unit = product.baseUnitAbbreviation;
          const { icon: Icon, color } = states.find(item => item.id === decision)!;
          return (
            <div key={product.productId} className="grid grid-cols-[1fr_auto] items-center gap-2 border-b px-2 py-3 text-sm last:border-0 hover:bg-muted/30 md:gap-4">
              <button type="button" className="grid min-w-0 grid-cols-2 items-center gap-3 text-left md:grid-cols-[2fr_1fr_1fr_1.3fr] md:gap-4" onClick={() => onAnalyze(product)}>
                <span className="col-span-2 grid min-w-0 gap-1 md:col-span-1">
                  <span className="font-medium">{product.commercialName}</span>
                  <span className="text-xs text-muted-foreground">{product.internalCode} · {product.supplierName}</span>
                </span>
                <span className="tabular-nums"><span className="block text-xs text-muted-foreground md:hidden">Disponibles útiles</span>{quantity(product.usableStock)} {unit}</span>
                <span className="tabular-nums"><span className="block text-xs text-muted-foreground md:hidden">Venta prevista</span>
                  {forecast ? quantity(forecast.centralDemand) + " " + unit : "Sin estimación"}
                  <span className="block text-xs text-muted-foreground">{product.forecast?.points.length || product.coverage.days} días</span>
                </span>
                <span className="col-span-2 grid gap-1 md:col-span-1">
                  <span className={"flex items-center gap-2 font-medium " + color}>
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    {decisionLabels[decision]}{decision === "buy" ? " " + quantity(order) + " " + unit : ""}
                    <ArrowRight className="ml-auto size-4 shrink-0" aria-hidden="true" />
                  </span>
                  {reasons.length > 0 && <span className="text-xs text-muted-foreground">{reasons[0]}</span>}
                  {decision === "buy" && order > shortage && <span className="text-xs text-muted-foreground">Faltan {quantity(shortage)} {unit} · Presentación completa</span>}
                </span>
              </button>
              <Button type="button" variant="ghost" size="icon" aria-label={"Cambiar criterio de " + product.commercialName} onClick={() => onEdit(product)}>
                <Settings2 aria-hidden="true" />
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
