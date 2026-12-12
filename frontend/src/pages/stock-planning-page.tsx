import type { FormEvent } from "react";
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ContextNavigation, purchasingNavigation } from "@/components/context-navigation";
import {
  AlertCircle,
  ChevronDown,
  ClipboardPenLine,
  PackageCheck,
  RefreshCcw,
  Settings2,
  ShieldAlert,
  ShoppingCart,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { StockCriticalitySchema } from "@pharmacy-pos/shared";
import {
  type StockCriticality,
  type StockPlanningDataError,
  type StockPlanningPresentationOption,
  type StockPlanningProduct,
  mapStockPlanningProductAnalytics,
  useStockPlanning
} from "@/modules/stock-planning";
import { ForecastConfidenceGuide, StaleForecastNotice } from "@/pages/stock-planning/stock-planning-forecast-summary";
import { StockPlanningGovernance } from "@/pages/stock-planning/stock-planning-governance";
import { StockPlanningDetail } from "@/pages/stock-planning/stock-planning-detail";
import { ReplenishmentTable } from "@/pages/stock-planning/stock-planning-replenishment";
import { StockPlanningParquetExports } from "@/pages/stock-planning/stock-planning-parquet-exports";

const quantityFormatter = new Intl.NumberFormat("es-BO", {
  maximumFractionDigits: 0
});

export function StockPlanningPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const planning = useStockPlanning();
  const [editingProduct, setEditingProduct] = useState<StockPlanningProduct | null>(null);
  const [detailProductId, setDetailProductId] = useState<string | null>(null);
  const productAnalytics = useMemo(
    () => planning.products.map((product) => ({
      analytics:
        planning.analyticsByProductId[product.productId] ??
        mapStockPlanningProductAnalytics(product, planning.executions),
      product
    })),
    [planning.analyticsByProductId, planning.executions, planning.products]
  );

  const outdated = new Set(productAnalytics.filter(row => row.analytics.freshness === "stale")
    .map(row => row.product.productId));
  const selected = planning.products.find(product => product.productId === detailProductId);
  const lastRun = planning.engineState?.latestExecution;

  if (!planning.canAccess) {
    return (
      <section className="mx-auto grid max-w-3xl gap-5">
        <Alert variant="destructive">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>Acceso no autorizado</AlertTitle>
          <AlertDescription>No tienes permiso para consultar las recomendaciones de compra.</AlertDescription>
        </Alert>
      </section>
    );
  }

  return (
    <section className="grid gap-6">
      <ContextNavigation ariaLabel="Opciones de abastecimiento" items={purchasingNavigation} />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Predicción y reposición</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {lastRun ? "Último cálculo · " + new Date(lastRun.startedAt).toLocaleString("es-BO", { timeZone: "America/La_Paz" })
              : "Sin cálculo disponible. Se muestra la referencia del mínimo."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => navigate("/purchases?status=draft")}><ShoppingCart aria-hidden="true" />Borradores</Button>
          <Button disabled={planning.status === "loading"} variant="outline" onClick={() => void planning.load()}>
            <RefreshCcw aria-hidden="true" />Actualizar lista
          </Button>
        </div>
      </header>
      {lastRun?.status === "failed" && <Alert variant="destructive"><AlertTitle>Falló el último cálculo. Revisa los resultados anteriores.</AlertTitle></Alert>}
      <Card>
        <CardContent className="p-0">
          <PlanningState
            status={planning.status}
            onRetry={() => void planning.load()}
          />

          {planning.status === "success" && <ReplenishmentTable
            key={searchParams.get("search") ?? ""}
            initialSearch={searchParams.get("search") ?? ""}
            products={planning.products}
            outdated={outdated}
            onAnalyze={(product) => {
              setDetailProductId(product.productId);
              if (product.forecast) void planning.loadDetail(product.productId);
            }}
            onEdit={(product) => {
              planning.clearUpdateError();
              setEditingProduct(product);
            }}
          />}
        </CardContent>
      </Card>

      <Collapsible className="group/advanced">
        <Card>
          <CardHeader>
            <CollapsibleTrigger asChild>
              <Button className="h-auto w-full justify-between gap-4 px-0 text-left" type="button" variant="ghost">
                <span className="flex items-start gap-3">
                  <span className="rounded-lg border bg-muted/30 p-2">
                    <Settings2 aria-hidden="true" className="size-4 text-primary" />
                  </span>
                  <span>
                    <span className="block font-semibold text-foreground">Administración y análisis</span>
                    <span className="mt-1 block text-xs font-normal leading-5 text-muted-foreground">
                      Recálculo, historial y exportaciones.
                    </span>
                  </span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className="size-4 shrink-0 transition-transform group-data-[state=open]/advanced:rotate-180"
                />
              </Button>
            </CollapsibleTrigger>
          </CardHeader>
          <CollapsibleContent>
            <CardContent className="grid gap-5 border-t pt-5">
              <StockPlanningGovernance
                canGovern={planning.canGovern}
                configuration={planning.configuration}
                engineState={planning.engineState}
                error={planning.governanceError}
                executions={planning.executions}
                operation={planning.governanceStatus}
                onRun={planning.runManualExecution}
                onSave={planning.updateConfiguration}
              />
              <ForecastConfidenceGuide />
              <StaleForecastNotice products={productAnalytics} />
              <StockPlanningParquetExports
                executions={planning.executions}
                products={planning.products}
                surface="stock-planning"
              />
            </CardContent>
          </CollapsibleContent>
        </Card>
      </Collapsible>

      <StockPlanningDetail
        data={planning.detailData}
        open={detailProductId !== null}
        status={planning.detailStatus}
        product={selected}
        outdated={selected && outdated.has(selected.productId)}
        onPurchase={product => {
          const pack = product.result.preferredPresentation;
          const params = new URLSearchParams({
            productId: product.productId,
            supplierId: product.supplierId,
            quantity: String(product.result.quantityBase),
            ...(pack ? { unitId: pack.unitId } : {})
          });
          navigate("/purchases/new?" + params.toString());
        }}
        onReviewDraft={product => navigate("/purchases?status=draft&supplierId=" + encodeURIComponent(product.supplierId))}
        onOpenChange={(open) => {
          if (!open) {
            setDetailProductId(null);
            planning.clearDetail();
          }
        }}
        onRetry={() => {
          if (detailProductId) void planning.loadDetail(detailProductId);
        }}
      />

      <ConfigurationDialog
        key={editingProduct?.productId ?? "closed"}
        globalCoverageDays={planning.configuration?.coverageDays ?? 30}
        open={editingProduct !== null}
        presentationOptions={
          editingProduct ? planning.presentationOptionsByProductId[editingProduct.productId] ?? [] : []
        }
        product={editingProduct}
        updateError={planning.updateError}
        updating={planning.updatingProductId === editingProduct?.productId}
        onOpenChange={(open) => {
          if (!open) {
            planning.clearUpdateError();
            setEditingProduct(null);
          }
        }}
        onSave={async (productId, input) => {
          const saved = await planning.updateProduct(productId, input);

          if (saved) {
            setEditingProduct(null);
          }
        }}
      />
    </section>
  );
}

function PlanningState({
  status,
  onRetry
}: {
  status: ReturnType<typeof useStockPlanning>["status"];
  onRetry: () => void;
}) {
  if (status === "loading") {
    return (
      <div className="grid gap-3 p-5">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner />
          Consultando productos y referencias configuradas…
        </div>
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (status === "empty") {
    return (
      <Empty className="m-5 border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <PackageCheck aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>Catálogo activo vacío</EmptyTitle>
          <EmptyDescription>
            Registra o activa productos farmacéuticos para preparar su criticidad, cobertura y presentación.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  if (status === "forbidden") {
    return (
      <Alert className="m-5" variant="destructive">
        <ShieldAlert aria-hidden="true" />
        <AlertTitle>Permiso insuficiente</AlertTitle>
        <AlertDescription>La sesión actual no puede consultar planificación de stock.</AlertDescription>
      </Alert>
    );
  }

  if (status === "error") {
    return (
      <Alert className="m-5" variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertTitle>No se pudo cargar la planificación</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <span>La consulta falló. Puedes volver a intentar sin perder cambios ya guardados.</span>
          <Button size="sm" type="button" variant="outline" onClick={onRetry}>
            Reintentar
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return null;
}

type ConfigurationDialogProps = {
  globalCoverageDays: number;
  open: boolean;
  presentationOptions: StockPlanningPresentationOption[];
  product: StockPlanningProduct | null;
  updateError: StockPlanningDataError | null;
  updating: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (
    productId: string,
    input: {
      coverageDays: number | null;
      criticality: StockCriticality;
      preferredPresentationId: string | null;
    }
  ) => Promise<void>;
};

function ConfigurationDialog({
  globalCoverageDays,
  open,
  presentationOptions,
  product,
  updateError,
  updating,
  onOpenChange,
  onSave
}: ConfigurationDialogProps) {
  const [criticality, setCriticality] = useState<StockCriticality>(product?.criticality ?? "normal");
  const [coverageMode, setCoverageMode] = useState<"global" | "product">(product?.coverage.source ?? "global");
  const [coverageDays, setCoverageDays] = useState(String(product?.coverage.days ?? globalCoverageDays));
  const [preferredPresentationId, setPreferredPresentationId] = useState(
    product?.configuredPresentationId === undefined
      ? product?.result.preferredPresentation?.id ?? ""
      : product.configuredPresentationId ?? ""
  );
  const parsedCoverageDays = Number(coverageDays);
  const coverageIsValid =
    coverageMode === "global" ||
    (Number.isInteger(parsedCoverageDays) && parsedCoverageDays >= 1 && parsedCoverageDays <= 365);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!product || !coverageIsValid) {
      return;
    }

    await onSave(product.productId, {
      coverageDays: coverageMode === "global" ? null : parsedCoverageDays,
      criticality,
      preferredPresentationId: preferredPresentationId || null
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form className="contents" onSubmit={(event) => void handleSubmit(event)}>
          <DialogHeader>
            <DialogTitle>Cambiar criterio de compra</DialogTitle>
            <DialogDescription>
              {product
                ? `${product.commercialName} · ${product.internalCode}. Define cuántos días quieres cubrir y su prioridad de abastecimiento.`
                : "Selecciona un medicamento para cambiar su criterio."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            {updateError ? (
              <Alert variant="destructive">
                <AlertCircle aria-hidden="true" />
                <AlertTitle>No se guardaron los cambios</AlertTitle>
                <AlertDescription>{getUpdateErrorMessage(updateError)}</AlertDescription>
              </Alert>
            ) : null}

            <Field label="Prioridad de abastecimiento">
              <NativeSelect
                className="w-full"
                value={criticality}
                onChange={(event) => {
                  const result = StockCriticalitySchema.safeParse(event.target.value);
                  if (result.success) setCriticality(result.data);
                }}
              >
                <NativeSelectOption value="normal">Normal</NativeSelectOption>
                <NativeSelectOption value="high">Alta</NativeSelectOption>
                <NativeSelectOption value="critical">Crítica</NativeSelectOption>
              </NativeSelect>
            </Field>

            <Field label="Días de cobertura">
              <NativeSelect
                className="w-full"
                value={coverageMode}
                onChange={(event) => {
                  if (event.target.value === "global" || event.target.value === "product") {
                    setCoverageMode(event.target.value);
                  }
                }}
              >
                <NativeSelectOption value="global">Usar criterio general ({globalCoverageDays} días)</NativeSelectOption>
                <NativeSelectOption value="product">Elegir días para este medicamento</NativeSelectOption>
              </NativeSelect>
            </Field>

            {coverageMode === "product" ? (
              <Field label="Cuántos días quieres cubrir">
                <Input
                  aria-invalid={!coverageIsValid}
                  max={365}
                  min={1}
                  step={1}
                  type="number"
                  value={coverageDays}
                  onChange={(event) => setCoverageDays(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">Admite entre 1 y 365 días.</p>
              </Field>
            ) : (
              <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
                Este medicamento usará la cobertura general de {globalCoverageDays} días.
              </div>
            )}

            <Field label="Cómo prefieres pedirlo">
              <NativeSelect
                className="w-full"
                value={preferredPresentationId}
                onChange={(event) => setPreferredPresentationId(event.target.value)}
              >
                <NativeSelectOption value="">Usar la unidad mínima</NativeSelectOption>
                {presentationOptions.map((option) => (
                  <NativeSelectOption key={option.id} value={option.id}>
                    {option.name} ({option.abbreviation}) · {quantityFormatter.format(option.conversionFactor)} unidades base
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {presentationOptions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Este producto todavía no tiene conversiones comerciales configuradas.
                </p>
              ) : null}
            </Field>
          </div>

          <DialogFooter>
            <Button disabled={updating} type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button disabled={updating || !coverageIsValid || !product} type="submit">
              {updating ? <Spinner /> : <ClipboardPenLine aria-hidden="true" />}
              Guardar criterio
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function getUpdateErrorMessage(error: StockPlanningDataError) {
  switch (error.code) {
    case "forbidden":
      return "Tu rol ya no permite modificar estos parámetros.";
    case "not-found":
      return "El producto ya no está disponible en el catálogo activo.";
    case "session-invalid":
      return "La sesión dejó de ser válida. Vuelve a iniciar sesión antes de guardar.";
    case "validation":
      return "Revisa la cobertura y la presentación seleccionada antes de intentarlo nuevamente.";
    default:
      return "Ocurrió un problema al guardar. Inténtalo nuevamente.";
  }
}

function Field({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="grid gap-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
