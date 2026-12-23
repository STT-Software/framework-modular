import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { observer } from "mobx-react-lite";
import {
  ArrowRightIcon,
  BuildingStorefrontIcon,
  CheckIcon,
  FunnelIcon,
  MagnifyingGlassIcon,
  MinusIcon,
  PlusIcon,
  ShoppingBagIcon,
  TicketIcon,
  TrashIcon,
  TruckIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { PageMeta } from "@/shell/meta";
import { confirmStorefrontOrder, discardPendingOrder, readPendingOrder } from "../pendingStorefrontOrder";
import { catalogApi, catalogImageUrl, type Storefront, type StorefrontReceipt } from "../../api/pedidosOperationApi";
import { assignSmartPhoto, type CatalogProduct } from "../domain/catalogDomain";
import { formatCOP } from "../domain/order";
import { storefrontTotals, toCents } from "../domain/money";
import { generateQrSvgDataUrl } from "../domain/orderBilling";
import { getProfilePreset } from "../domain/profilePresets";
import { CHECKOUT_DEMO_COPY } from "../checkoutDemoCopy";
import { Input } from "@/elements/form/input";
import { Label } from "@/elements/form/label";
import {
  normalizeCustomer,
  validateCustomer,
  type Customer,
  type CustomerErrors,
  type StorefrontOrder,
} from "../storefrontCustomer";

const emptyCustomer = { customerName: "", customerPhone: "", address: "" };

interface MenuItem {
  id: string;
  name: string;
  category: string;
  description: string;
  subtext?: string;
  price: number;
  image: string;
  variants?: string[];
  badge?: string;
}

const VARIANT_KEY_SEPARATOR = "::";

function makeCartKey(productId: string, variant?: string): string {
  return variant ? `${productId}${VARIANT_KEY_SEPARATOR}${variant}` : productId;
}

function parseCartKey(key: string): { productId: string; variant?: string } {
  const idx = key.indexOf(VARIANT_KEY_SEPARATOR);
  if (idx === -1) return { productId: key };
  return {
    productId: key.slice(0, idx),
    variant: key.slice(idx + VARIANT_KEY_SEPARATOR.length) || undefined,
  };
}

function mapCatalogProductToMenuItem(
  item: CatalogProduct,
  index: number,
): MenuItem {
  return {
    id: item.id || `prod-${index}`,
    name: item.name || "Producto",
    category: item.category || "General",
    description: item.description || "",
    subtext: item.description ? item.description.slice(0, 36) : undefined,
    price: Number(item.price) || 0,
    image: item.image ? catalogImageUrl(item.image) : assignSmartPhoto(item.name, item.category),
    variants: item.variants && item.variants.length > 0 ? [...item.variants] : undefined,
  };
}

export const PublicCatalogPage: React.FC = () => {
  const { businessId } = useParams<{ businessId?: string }>();
  const [searchParams] = useSearchParams();
  const id = businessId || searchParams.get("org") || "";
  return <StorefrontPage key={id} resolvedBusinessId={id} />;
};

const StorefrontPage = observer(({ resolvedBusinessId }: { resolvedBusinessId: string }) => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [shop, setShop] = useState<Storefront | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [orderError, setOrderError] = useState("");
  const inFlight = useRef(false);
  const [pending, setPending] = useState(() => readPendingOrder(resolvedBusinessId));
  const [receipt, setReceipt] = useState<StorefrontReceipt | null>(null);
  const preset = getProfilePreset(shop?.profile);
  const businessName = shop?.name ?? "Catálogo";
  const businessTagline =
    searchParams.get("eslogan") || preset.storefront.tagline;
  const coverUrl = searchParams.get("portada") || "";
  const logoUrl = searchParams.get("logo") || "";
  const [customer, setCustomer] = useState(emptyCustomer);
  const [fieldErrors, setFieldErrors] = useState<CustomerErrors>({});
  const paramModality = searchParams.get("modalidad");

  const products = useMemo(() => shop?.products.map(mapCatalogProductToMenuItem) ?? [], [shop]);

  const [modality, setModality] = useState<"domicilio" | "retiro">(
    paramModality === "retiro" ? "retiro" : "domicilio",
  );
  const [activeCategory, setActiveCategory] = useState<string>("Todos");
  const [search, setSearch] = useState<string>("");
  const [sortPriceAsc, setSortPriceAsc] = useState<boolean | null>(null);
  const [filterMenuOpen, setFilterMenuOpen] = useState<boolean>(false);
  const filterMenuRef = useRef<HTMLDivElement>(null);
  const [selectedVariants, setSelectedVariants] = useState<Record<string, string>>({});
  const [cart, setCart] = useState<Record<string, number>>({});
  const [promoActive, setPromoActive] = useState<boolean>(true);
  const [paymentModalOpen, setPaymentModalOpen] = useState<boolean>(false);
  const [savingOrder, setSavingOrder] = useState<boolean>(false);
  useEffect(() => {
    let active = true;
    setShop(null);
    setCart({});
    setReceipt(null);
    setPaymentModalOpen(false);
    setUnavailable(!resolvedBusinessId);
    if (!resolvedBusinessId) return;
    void catalogApi.storefront(resolvedBusinessId).then(data => {
      if (!active) return;
      setShop(data);
      setModality(data.modalities.includes("pickup") &&
        (paramModality === "retiro" || !data.modalities.includes("delivery")) ? "retiro" : "domicilio");
    }).catch(() => { if (active) setUnavailable(true); });
    return () => { active = false; };
  }, [resolvedBusinessId, paramModality]);

  const [syncedCartSignature, setSyncedCartSignature] = useState<string>("");

  const fulfillment = modality === "domicilio" ? "delivery" : "pickup";
  const buyer = normalizeCustomer(customer, fulfillment);
  const cartSignature = JSON.stringify({ cart, modality, promoActive, ...buyer });

  function showFieldErrors(errors: CustomerErrors) {
    setFieldErrors(errors);
    const first = Object.keys(errors)[0];
    if (first) {
      // Let React re-enable the form after an API rejection before moving focus.
      requestAnimationFrame(() => document.getElementById("buyer-" + first)?.focus());
    }
  }

  function customerField(field: keyof Customer, label: string, autoComplete: string, hint?: string) {
    const id = "buyer-" + field;
    const error = fieldErrors[field];
    return (
      <div>
        <Label htmlFor={id} className="font-semibold text-gray-900 dark:text-gray-900">{label}</Label>
        <Input
          id={id}
          name={field}
          type={field === "customerPhone" ? "tel" : "text"}
          autoComplete={autoComplete}
          required
          value={customer[field]}
          error={Boolean(error)}
          aria-describedby={error || hint ? id + "-help" : undefined}
          className="bg-white text-base text-gray-900 dark:bg-white dark:text-gray-900"
          onChange={event => {
            setCustomer({ ...customer, [field]: event.target.value });
            if (error) setFieldErrors({ ...fieldErrors, [field]: undefined });
            setOrderError("");
          }}
        />
        {(error || hint) && (
          <p id={id + "-help"} role={error ? "alert" : undefined}
            className={error ? "mt-1.5 text-xs text-red-700" : "mt-1.5 text-xs text-gray-600"}>
            {error || hint}
          </p>
        )}
      </div>
    );
  }

  useEffect(() => {
    if (syncedCartSignature && cartSignature !== syncedCartSignature) {
      setReceipt(null);
      setSyncedCartSignature("");
    }
  }, [cartSignature, syncedCartSignature]);

  useEffect(() => {
    if (!filterMenuOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (
        filterMenuRef.current &&
        !filterMenuRef.current.contains(event.target as Node)
      ) {
        setFilterMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setFilterMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [filterMenuOpen]);

  const addItem = (id: string) => {
    setCart((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  };

  const removeItem = (id: string) => {
    setCart((prev) => {
      const next = { ...prev };
      if ((next[id] || 0) <= 1) {
        delete next[id];
      } else {
        next[id] -= 1;
      }
      return next;
    });
  };

  const deleteItemCompletely = (id: string) => {
    setCart((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const categories = useMemo(() => {
    const seen: string[] = [];
    for (const product of products) {
      const cat = (product.category || "").trim();
      if (cat && !seen.includes(cat)) seen.push(cat);
    }
    return ["Todos", ...seen];
  }, [products]);

  useEffect(() => {
    if (activeCategory !== "Todos" && !categories.includes(activeCategory)) {
      setActiveCategory("Todos");
    }
  }, [activeCategory, categories]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = products.filter((prod) => {
      const matchCat =
        activeCategory === "Todos" ||
        prod.category.toLowerCase() === activeCategory.toLowerCase();
      const matchSearch =
        query === "" ||
        prod.name.toLowerCase().includes(query) ||
        prod.description.toLowerCase().includes(query) ||
        prod.category.toLowerCase().includes(query) ||
        (prod.variants?.some((v) => v.toLowerCase().includes(query)) ?? false);
      return matchCat && matchSearch;
    });
    if (sortPriceAsc === true) {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortPriceAsc === false) {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return list;
  }, [products, activeCategory, search, sortPriceAsc]);

  const totalUnits = Object.values(cart).reduce((acc, qty) => acc + qty, 0);
  const subtotalCents = Object.entries(cart).reduce((acc, [cartKey, qty]) => {
    const { productId } = parseCartKey(cartKey);
    const prod = products.find((p) => p.id === productId);
    return acc + (prod ? toCents(prod.price) * qty : 0);
  }, 0);

  const { subtotal, discount, shippingFee, total } = storefrontTotals(
    subtotalCents, promoActive, totalUnits > 0 && modality === "domicilio" ? shop : null, receipt,
  );
  const orderRef = receipt?.code;
  const checkoutPath = receipt ? `/checkout/${receipt.code}?${new URLSearchParams({
    org: resolvedBusinessId, receipt: receipt.id, negocio: businessName,
  })}` : "";
  const qrDataUrl = useMemo(
    () => paymentModalOpen && checkoutPath ? generateQrSvgDataUrl(window.location.origin + checkoutPath) : "",
    [paymentModalOpen, checkoutPath],
  );

  const handleProceedToPayment = async () => {
    if (!totalUnits || inFlight.current || !shop) return;
    const errors = validateCustomer(customer, fulfillment);
    showFieldErrors(errors);
    if (Object.keys(errors).length) return;
    if (receipt && syncedCartSignature === cartSignature) {
      setPaymentModalOpen(true);
      return;
    }
    inFlight.current = true;
    setSavingOrder(true);
    setOrderError("");
    try {
      const input: StorefrontOrder = {
        catalogVersion: shop.version, policyVersion: shop.policyVersion, ...buyer,
        modality: fulfillment,
        promotion: promoActive,
        items: Object.entries(cart).map(([key, quantity]) => ({ ...parseCartKey(key), quantity })),
      };
      const result = await confirmStorefrontOrder(resolvedBusinessId, input, pending);
      setPending(result.pending);
      setOrderError(result.fieldErrors ? "" : result.error);
      if (result.fieldErrors) showFieldErrors(result.fieldErrors);
      if (result.receipt) {
        setReceipt(result.receipt);
        setSyncedCartSignature(cartSignature);
        setPaymentModalOpen(true);
      }
    } finally {
      inFlight.current = false;
      setSavingOrder(false);
    }
  };

  if (unavailable) return <p role="alert">Este catálogo no está disponible.</p>;
  if (!shop) return <div aria-busy="true" className="m-8 h-64 animate-pulse rounded-3xl bg-gray-100" />;
  if (!shop.modalities.includes("delivery") && !shop.modalities.includes("pickup")) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16 text-center">
        <h1 className="text-xl font-semibold">{businessName}</h1>
        <p role="status" className="mt-3">Por ahora atendemos solo en el establecimiento. Los pedidos en línea están desactivados.</p>
      </main>
    );
  }

  return (
    <>
      <PageMeta
        title={`Necto · ${businessName}`}
        description="Selecciona tus platos y productos favoritos"
      />

      <div
        aria-busy={savingOrder}
        style={{ fontFamily: "'DM Sans', sans-serif" }}
        className="min-h-screen bg-[#ECECEC]/30 text-[#212121] p-4 sm:p-6 lg:p-8 antialiased selection:bg-[#190088] selection:text-white"
      >
        <fieldset disabled={savingOrder} className="min-w-0 max-w-[1500px] mx-auto space-y-6">
          {pending && !orderError && !savingOrder && (
            <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-bold">Hay un pedido anterior sin confirmar.</p>
              <p>El pedido pudo haberse registrado. Repite los datos de contacto y entrega, los productos y la promoción.
                Luego pulsa «Verificar pedido» antes de volver a comprar.</p>
            </div>
          )}
          {/* ── BANNER Y FOTO DE MARCA DEL NEGOCIO (DISEÑO NECTO / KASIRIN) ── */}
          <div className="relative overflow-hidden rounded-3xl border border-[#ECECEC] bg-white shadow-sm">
            {/* Banner superior de portada */}
            <div className="h-44 sm:h-52 w-full relative overflow-hidden bg-gradient-to-r from-[#190088] via-[#212121] to-[#190088]">
              {coverUrl ? (
                <img
                  src={coverUrl}
                  alt="Portada del negocio"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full relative flex items-center justify-center overflow-hidden">
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-[#97D6DF]/20 via-transparent to-transparent" />
                  <BuildingStorefrontIcon aria-hidden="true" className="size-12 text-white/80" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />
            </div>

            {/* Fila de identidad del negocio: Logo, Nombre, Eslogan, Buscador y Filtro */}
            <div className="relative flex flex-col gap-4 px-5 pb-5 sm:px-6 sm:pb-6 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                <div className="-mt-12 sm:-mt-14 w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white p-1.5 shadow-md border border-[#ECECEC] shrink-0 overflow-hidden">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={businessName}
                      className="w-full h-full object-cover rounded-xl"
                    />
                  ) : (
                    <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#FF3F1A] to-[#190088] flex items-center justify-center text-white text-[28px] font-bold">
                      {(businessName || "N")[0].toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="min-w-0 space-y-1 sm:pt-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="min-w-0 text-2xl sm:text-3xl font-bold text-[#190088] tracking-tight leading-tight [overflow-wrap:anywhere]">
                      {businessName}
                    </h1>
                    <span className="px-2.5 py-0.5 rounded-full text-[12px] font-bold bg-[#97D6DF]/30 text-[#190088] border border-[#97D6DF]/50">
                      Catálogo
                    </span>
                  </div>

                  <p className="text-sm text-gray-700 max-w-xl [overflow-wrap:anywhere]">
                    {businessTagline}
                  </p>
                </div>
              </div>

              {/* Buscador y filtro */}
              <div className="flex items-center gap-3 shrink-0 relative">
                <div className="relative w-full sm:w-64">
                  <MagnifyingGlassIcon className="w-4 h-4 text-[#212121]/50 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    aria-label={preset.storefront.searchPlaceholder}
                    placeholder="Buscar"
                    className="w-full h-11 pl-11 pr-8 bg-[#ECECEC]/30 text-[#212121] text-[14px] font-normal placeholder:text-gray-600 rounded-full border border-[#ECECEC] focus:border-[#97D6DF] focus:outline-none transition-colors"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch("")}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px] font-bold text-[#212121]/50 hover:text-[#FF3F1A] cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>

                <div ref={filterMenuRef} className="relative">
                  <button
                    type="button"
                    aria-expanded={filterMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setFilterMenuOpen((prev) => !prev)}
                    className={`h-11 px-4 border rounded-full text-[14px] font-normal flex items-center gap-2 shadow-2xs transition-colors shrink-0 cursor-pointer ${
                      sortPriceAsc !== null
                        ? "bg-[#190088] border-[#190088] text-white font-semibold"
                        : "bg-white border-[#ECECEC] text-[#212121] hover:bg-[#EFE6D3]/40"
                    }`}
                  >
                    <FunnelIcon className="w-4 h-4" />
                    <span>Filtrar</span>
                  </button>

                  {filterMenuOpen && (
                    <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-white border border-[#ECECEC] shadow-xl p-1.5 z-30">
                      <button
                        type="button"
                        onClick={() => {
                          setSortPriceAsc(null);
                          setFilterMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs cursor-pointer ${
                          sortPriceAsc === null
                            ? "bg-[#190088]/10 text-[#190088] font-bold"
                            : "text-[#212121] hover:bg-[#ECECEC]/40"
                        }`}
                      >
                        Orden recomendado
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSortPriceAsc(true);
                          setFilterMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs cursor-pointer ${
                          sortPriceAsc === true
                            ? "bg-[#190088]/10 text-[#190088] font-bold"
                            : "text-[#212121] hover:bg-[#ECECEC]/40"
                        }`}
                      >
                        Precio: menor a mayor
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSortPriceAsc(false);
                          setFilterMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs cursor-pointer ${
                          sortPriceAsc === false
                            ? "bg-[#190088]/10 text-[#190088] font-bold"
                            : "text-[#212121] hover:bg-[#ECECEC]/40"
                        }`}
                      >
                        Precio: mayor a menor
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* ── BARRA DE CATEGORÍAS HORIZONTAL CON ESTILO DE PÍLDORAS ── */}
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none">
            {categories.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-5 py-2 rounded-full text-[14px] transition-all shrink-0 cursor-pointer ${
                    active
                      ? "bg-[#190088] text-white font-bold shadow-xs"
                      : "bg-white text-[#212121] font-normal border border-[#ECECEC] hover:bg-[#EFE6D3]/50"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* ── CUERPO PRINCIPAL CON 2 COLUMNAS SIMÉTRICAS ── */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            {/* ── COLUMNA IZQUIERDA: GRID DE PRODUCTOS ── */}
            <div className="lg:col-span-7 xl:col-span-8">
              {filteredProducts.length === 0 ? (
                <div className="bg-white rounded-3xl p-12 text-center border border-[#ECECEC] shadow-2xs space-y-3">
                  <p className="text-[16px] font-normal text-[#212121]/70">
                    No hay productos disponibles en esta categoría.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch("");
                      setActiveCategory("Todos");
                      setSortPriceAsc(null);
                    }}
                    className="text-[14px] font-bold text-[#FF3F1A] hover:underline cursor-pointer"
                  >
                    Ver todos los productos
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {filteredProducts.map((prod) => {
                    const activeVariant = prod.variants?.length
                      ? (selectedVariants[prod.id] ?? prod.variants[0])
                      : undefined;
                    const cartKey = makeCartKey(prod.id, activeVariant);
                    const qty = cart[cartKey] || 0;

                    return (
                      <div
                        key={prod.id}
                        className="bg-white rounded-2xl p-4 border border-[#ECECEC] shadow-2xs hover:shadow-md transition-all flex flex-col justify-between group"
                      >
                        {/* Fila superior: Foto a la izquierda, título y descripción a la derecha */}
                        <div className="flex items-start gap-3.5">
                          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden shrink-0 bg-[#ECECEC]/30">
                            <img
                              src={prod.image}
                              alt={prod.name}
                              onError={(e) => {
                                const img = e.currentTarget as HTMLImageElement;
                                if (img.dataset.fallbackApplied === "1") return;
                                img.dataset.fallbackApplied = "1";
                                img.src = assignSmartPhoto(prod.name, prod.category);
                              }}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              loading="lazy"
                            />
                          </div>

                          <div className="flex-1 min-w-0">
                            <h3 className="text-[16px] font-bold text-[#212121] leading-tight line-clamp-2">
                              {prod.name}
                            </h3>
                            <p className="text-[12px] font-light text-[#212121]/70 line-clamp-2 mt-1 leading-snug">
                              {prod.description ||
                                prod.subtext ||
                                "Seleccionado especialmente para tu pedido."}
                            </p>

                          </div>
                        </div>

                        {/* Selector interactivo de tallas / variantes */}
                        {prod.variants && prod.variants.length > 0 && (
                          <div
                            className="mt-3 flex flex-wrap items-center gap-1.5"
                            role="group"
                            aria-label={`Opciones de ${prod.name}`}
                          >
                            {prod.variants.map((variant) => {
                              const isSelected = activeVariant === variant;
                              const variantQty = cart[makeCartKey(prod.id, variant)] || 0;
                              return (
                                <button
                                  key={variant}
                                  type="button"
                                  aria-pressed={isSelected}
                                  onClick={() =>
                                    setSelectedVariants((prev) => ({
                                      ...prev,
                                      [prod.id]: variant,
                                    }))
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold transition-all cursor-pointer ${
                                    isSelected
                                      ? "border-[#190088] bg-[#190088] text-white shadow-2xs"
                                      : "border-[#ECECEC] bg-[#ECECEC]/40 text-[#212121] hover:border-[#190088]/40"
                                  }`}
                                >
                                  <span>{variant}</span>
                                  {variantQty > 0 && (
                                    <span
                                      className={`rounded-full px-1 text-[10px] ${
                                        isSelected
                                          ? "bg-white/25 text-white"
                                          : "bg-[#190088]/10 text-[#190088]"
                                      }`}
                                    >
                                      {variantQty}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {/* Fila inferior: Precio a la izquierda, selector + / - a la derecha */}
                        <div className="flex items-center justify-between pt-3 mt-3 border-t border-[#ECECEC]/60">
                          <span className="text-[18px] font-bold text-[#212121]">
                            {formatCOP(prod.price)}
                          </span>

                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => removeItem(cartKey)}
                              disabled={qty === 0}
                              className={`w-8 h-8 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                                qty > 0
                                  ? "bg-[#ECECEC] hover:bg-[#ECECEC]/80 text-[#212121] active:scale-95"
                                  : "bg-[#ECECEC]/40 text-[#212121]/30 cursor-not-allowed"
                              }`}
                              title="Disminuir"
                              aria-label={`Disminuir ${prod.name}${activeVariant ? ` (${activeVariant})` : ""}`}
                            >
                              <MinusIcon className="w-4 h-4 stroke-[2.5]" />
                            </button>

                            <span className="text-[14px] font-bold text-[#212121] min-w-[16px] text-center">
                              {qty}
                            </span>

                            <button
                              type="button"
                              onClick={() => addItem(cartKey)}
                              className="w-8 h-8 rounded-full bg-[#10B981] hover:bg-[#059669] text-white flex items-center justify-center shadow-xs active:scale-95 transition-all cursor-pointer"
                              title="Aumentar"
                              aria-label={`Agregar ${prod.name}${activeVariant ? ` (${activeVariant})` : ""}`}
                            >
                              <PlusIcon className="w-4 h-4 stroke-[2.5]" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ── COLUMNA DERECHA: TARJETA DE TU PEDIDO ALINEADA SIMÉTRICAMENTE ── */}
            <div className="lg:col-span-5 xl:col-span-4">
              <form
                noValidate
                aria-label="Tu pedido"
                onSubmit={event => {
                  event.preventDefault();
                  void handleProceedToPayment();
                }}
                className="bg-white rounded-3xl p-4 sm:p-6 border border-[#ECECEC] shadow-sm flex flex-col space-y-5 lg:sticky lg:top-8"
              >
                {/* Cabecera del carrito */}
                <div className="flex items-center justify-between">
                  <h2 className="text-[24px] font-bold text-[#190088] tracking-tight">
                    Tu Pedido
                  </h2>

                  {totalUnits > 0 && (
                    <button
                      type="button"
                      onClick={() => setCart({})}
                      className="text-[12px] font-bold text-[#FF3F1A] hover:underline cursor-pointer"
                    >
                      Vaciar todo
                    </button>
                  )}
                </div>

                {/* Lista de productos en la comanda */}
                {totalUnits === 0 ? (
                  <div className="py-12 text-center space-y-3 bg-[#EFE6D3]/20 rounded-2xl border border-dashed border-[#ECECEC]">
                    <ShoppingBagIcon className="w-10 h-10 text-[#212121]/30 mx-auto" />
                    <p className="text-[14px] font-normal text-[#212121]/70 px-4">
                      {preset.storefront.emptyCartCopy}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                    {Object.entries(cart).map(([cartKey, qty]) => {
                      const { productId, variant } = parseCartKey(cartKey);
                      const prod = products.find((p) => p.id === productId);
                      if (!prod) return null;
                      return (
                        <div
                          key={cartKey}
                          className="bg-[#EFE6D3]/30 border border-[#ECECEC] rounded-2xl p-3 flex items-center justify-between gap-3 shadow-2xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-5 h-5 rounded-md bg-[#212121] text-white flex items-center justify-center shrink-0">
                              <CheckIcon className="w-3.5 h-3.5 stroke-[3]" />
                            </div>

                            <img
                              src={prod.image}
                              alt={prod.name}
                              onError={(e) => {
                                const img = e.currentTarget as HTMLImageElement;
                                if (img.dataset.fallbackApplied === "1") return;
                                img.dataset.fallbackApplied = "1";
                                img.src = assignSmartPhoto(prod.name, prod.category);
                              }}
                              className="w-14 h-14 rounded-full object-cover shrink-0 shadow-2xs"
                            />

                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <h4 className="text-[14px] font-bold text-[#190088] truncate">
                                  {prod.name}
                                </h4>
                                {variant && (
                                  <span className="shrink-0 rounded-md bg-[#190088]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#190088]">
                                    {variant}
                                  </span>
                                )}
                              </div>
                              <p className="text-[12px] font-light text-[#212121]/70 truncate">
                                {prod.subtext || prod.category}
                              </p>
                              <p className="text-[14px] font-bold text-[#212121] mt-0.5">
                                Total {formatCOP(toCents(prod.price) * qty / 100)}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-col items-end justify-between gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => deleteItemCompletely(cartKey)}
                              className="text-[#212121]/40 hover:text-[#FF3F1A] transition-colors cursor-pointer"
                              title="Eliminar producto"
                              aria-label={`Eliminar ${prod.name}${variant ? ` (${variant})` : ""}`}
                            >
                              <TrashIcon className="w-4 h-4" />
                            </button>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => removeItem(cartKey)}
                                className="w-6 h-6 rounded-full bg-[#ECECEC] hover:bg-[#ECECEC]/80 text-[#212121] flex items-center justify-center text-[12px] font-bold cursor-pointer transition-colors active:scale-95"
                                title="Disminuir"
                              >
                                −
                              </button>
                              <span className="text-[13px] font-bold text-[#212121] min-w-[14px] text-center">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => addItem(cartKey)}
                                className="w-6 h-6 rounded-full bg-[#10B981] hover:bg-[#059669] text-white flex items-center justify-center text-[12px] font-bold cursor-pointer transition-colors active:scale-95 shadow-xs"
                                title="Aumentar"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Banner de cupón / promoción */}
                <div className="bg-[#EFE6D3] rounded-2xl p-3 border border-[#ECECEC] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <TicketIcon className="w-4 h-4 text-[#190088]" />
                    <span className="text-[12px] font-bold text-[#190088]">
                      Descuento Especial (10%)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPromoActive(!promoActive)}
                    className="px-3 py-1 bg-white text-[#FF3F1A] rounded-full text-[12px] font-bold border border-[#ECECEC] hover:bg-[#FF3F1A] hover:text-white transition-colors cursor-pointer"
                  >
                    {promoActive ? "Quitar" : "Aplicar"}
                  </button>
                </div>

                <fieldset className="min-w-0 space-y-4">
                  <legend className="mb-3 text-lg font-bold text-[#190088]">Datos del comprador</legend>
                  {customerField("customerName", "Nombre completo", "name")}
                  {customerField("customerPhone", "Teléfono / WhatsApp", "tel",
                    "De 7 a 15 dígitos. Puedes incluir el indicativo del país.")}
                  <fieldset className="min-w-0">
                    <legend className="mb-2 text-sm font-semibold text-gray-900">¿Cómo recibes tu pedido?</legend>
                    <div className="flex gap-2">
                      {(["domicilio", "retiro"] as const).map(option => {
                        const delivery = option === "domicilio";
                        if (!shop.modalities.includes(delivery ? "delivery" : "pickup")) return null;
                        const Icon = delivery ? TruckIcon : BuildingStorefrontIcon;
                        return (
                          <label key={option} className="flex-1 cursor-pointer">
                            <input className="peer sr-only" type="radio" name="modality" value={option}
                              checked={option === modality}
                              onChange={() => {
                                setModality(option);
                                setFieldErrors({ ...fieldErrors, address: undefined });
                                setOrderError("");
                              }}
                            />
                            <span className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 peer-checked:border-[#190088] peer-checked:bg-[#190088]/5 peer-checked:text-[#190088] peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-600">
                              <Icon aria-hidden="true" className="size-4" />
                              {delivery ? "Domicilio" : "Retiro"}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                  {modality === "domicilio"
                    ? customerField("address", "Dirección completa de entrega", "street-address",
                      "Incluye calle, número, barrio, apartamento o referencia y ciudad.")
                    : (
                      <div className="rounded-xl bg-gray-50 p-3 text-sm text-gray-800">
                        <p className="font-bold text-[#190088]">Retiro en tienda</p>
                        <p className="mt-1 [overflow-wrap:anywhere]">{businessName}</p>
                      </div>
                    )}
                </fieldset>

                {/* Desglose financiero */}
                <div className="space-y-2 border-t border-[#ECECEC] pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-normal text-[#212121]">
                      Subtotal productos
                    </span>
                    <span className="text-[14px] font-bold text-[#212121]">
                      {formatCOP(subtotal)}
                    </span>
                  </div>

                  {discount > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-[14px] font-normal text-[#212121]">
                        Descuento
                      </span>
                      <span className="text-[14px] font-bold text-[#FF3F1A]">
                        -{formatCOP(discount)}
                      </span>
                    </div>
                  )}

                  {modality === "domicilio" && (
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-[#212121]">Costo de envío</span>
                      <span className="text-sm font-bold text-[#212121]">
                        {shop.shippingPricingMode === "to_confirm"
                          ? "Por confirmar" : shippingFee === 0 ? "Gratis" : formatCOP(shippingFee)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-baseline justify-between pt-2 border-t border-[#ECECEC]">
                    <span className="text-[16px] font-bold text-[#212121]">
                      Total a pagar
                    </span>
                    <span className="text-[36px] font-bold text-[#190088] leading-none">
                      {formatCOP(total)}
                    </span>
                  </div>
                </div>

                {orderError && <p role="alert" className={pending ? "text-sm text-amber-900" : "text-sm text-red-700"}>{orderError}</p>}
                {pending && (
                  <details className="text-sm text-[#212121]">
                    <summary className="cursor-pointer font-medium underline">Descartar intento pendiente</summary>
                    <p className="my-2">Esto no cancela un pedido que ya se haya registrado. Si lo descartas, la próxima confirmación creará otro pedido.</p>
                    <button
                      type="button"
                      className="rounded-full border border-[#190088] px-4 py-2 font-bold text-[#190088]"
                      onClick={() => {
                        discardPendingOrder(resolvedBusinessId);
                        setPending(null);
                        setOrderError("");
                      }}
                    >
                      Descartar e iniciar una compra nueva
                    </button>
                  </details>
                )}
                <button
                  type="submit"
                  disabled={totalUnits === 0 || savingOrder}
                  className="w-full py-4 rounded-full bg-[#FF3F1A] hover:bg-[#FF3F1A]/90 active:scale-98 disabled:opacity-40 disabled:cursor-not-allowed text-white text-[16px] font-bold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{pending ? "Verificar pedido" : preset.storefront.ctaLabel}</span>
                  <ArrowRightIcon className="w-4 h-4 stroke-[2.5]" />
                </button>
              </form>
            </div>
          </div>
        </fieldset>

        {savingOrder && <div className="fixed inset-0 z-50 grid place-items-center bg-white/75" role="status">Confirmando pedido…</div>}
        {/* ── MODAL DE PROCEDER AL PAGO (EN LÍNEA / QR / BOT) ── */}
        {paymentModalOpen && receipt && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-[#ECECEC] overflow-hidden flex flex-col max-h-[90vh]">
              <div className="bg-[#190088] text-white px-6 py-5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingBagIcon className="w-5 h-5 text-[#97D6DF]" />
                  <span className="text-[16px] font-bold text-white">
                    Confirmar Pedido {orderRef}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="text-white/80 hover:text-white text-[16px] font-bold cursor-pointer"
                  aria-label="Cerrar confirmación"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-5">
                <div className="text-center space-y-1">
                  <h3 className="text-[24px] font-bold text-[#190088]">
                    {formatCOP(total)} {shop.currency}
                  </h3>
                  <p className="text-[14px] font-normal text-[#212121]/70">
                    Cliente: <b className="[overflow-wrap:anywhere]">{buyer.customerName}</b> •{" "}
                    {modality === "domicilio"
                      ? preset.storefront.deliveryLabel
                      : preset.storefront.pickupLabel}
                  </p>
                </div>

                <div className="bg-[#EFE6D3]/40 rounded-2xl p-4 border border-[#ECECEC] space-y-2 text-[14px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-normal text-[#212121]">
                      Destino:
                    </span>
                    <span className="ml-3 min-w-0 text-right text-sm font-bold text-[#212121] [overflow-wrap:anywhere]">
                      {modality === "domicilio" ? buyer.address : businessName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[14px] font-normal text-[#212121]">
                      Total artículos:
                    </span>
                    <span className="text-[14px] font-bold text-[#212121]">
                      {totalUnits} unidades
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-[#ECECEC] pt-2">
                    <span className="text-[14px] font-normal text-[#212121]">
                      Estado sincronización:
                    </span>
                    <span className="text-[12px] font-bold text-[#190088]">
                      Pedido registrado
                    </span>
                  </div>
                </div>

                {qrDataUrl && (
                  <div className="text-center space-y-2 py-2">
                    <div className="inline-block p-3 bg-white border border-[#ECECEC] rounded-2xl shadow-2xs">
                      <img
                        src={qrDataUrl}
                        alt="Código QR de Pago"
                        className="w-40 h-40 mx-auto"
                      />
                    </div>
                    <p className="text-[12px] font-light text-[#212121]/70">
                      {CHECKOUT_DEMO_COPY.storefrontQrCaption}
                    </p>
                  </div>
                )}

                <div
                  role="note"
                  className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-[12.5px] leading-snug text-amber-950"
                >
                  <p className="font-bold">Pago en línea de demostración</p>
                  <p className="mt-0.5">{CHECKOUT_DEMO_COPY.storefrontNotice}</p>
                </div>

                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate(checkoutPath)}
                    className="w-full py-4 rounded-full bg-[#FF3F1A] hover:bg-[#FF3F1A]/90 text-white text-[16px] font-bold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>{CHECKOUT_DEMO_COPY.storefrontCta}</span>
                    <ArrowRightIcon className="w-4 h-4 stroke-[2.5]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPaymentModalOpen(false);
                      setReceipt(null);
                      setSyncedCartSignature("");
                      setCart({});
                      setCustomer(emptyCustomer);
                      setFieldErrors({});
                    }}
                    className="w-full py-3 text-[14px] font-normal text-[#212121]/70 hover:text-[#212121] text-center cursor-pointer"
                  >
                    Continuar comprando
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
});

export default PublicCatalogPage;
