import { makeAutoObservable, runInAction } from "mobx";
import { catalogApi, catalogImageUrl, PedidosOperationApiError, type CatalogWorkspace } from "../../api/pedidosOperationApi";
import type { OrdersProfileId } from "../../types";
import { parseCatalogBulkText, type CatalogFileEntry, type CatalogProduct } from "../domain/catalogDomain";
import { roundMoney } from "../domain/money";
import { createCatalogProductsForProfile } from "../domain/profilePresets";

type ProductInput = Omit<CatalogProduct, "id" | "createdAt">;
type WithToken = <T>(call: (token: string) => Promise<T>) => Promise<T>;
export interface CatalogAlertBanner {
  tone: "success" | "error";
  message: string;
}

function makeId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function product(input: ProductInput, original?: CatalogProduct): CatalogProduct {
  const variants = input.variants?.map(value => value.trim()).filter(Boolean);
  return {
    id: original?.id ?? makeId("prod"),
    createdAt: original?.createdAt ?? new Date().toISOString(),
    name: input.name.trim(),
    description: input.description.trim(),
    category: input.category.trim() || "Otros",
    price: Math.max(0, roundMoney(input.price)),
    available: input.available,
    // Generated SVG covers are visual fallbacks, never part of the draft.
    image: input.image?.startsWith("data:") ? undefined : input.image || undefined,
    gallery: input.gallery?.length ? [...input.gallery] : undefined,
    variants: variants?.length ? variants : undefined,
  };
}

export class CatalogStore {
  products: CatalogProduct[] = [];
  published: CatalogProduct[] = [];
  fileLibrary: CatalogFileEntry[] = [];
  folders: string[] = [];
  version = 0;
  draftVersion = 0;
  loaded = false;
  loading = false;
  saving = false;
  conflict = false;
  publishedSuccess = false;
  alertBanner: CatalogAlertBanner | null = null;

  constructor(
    private readonly businessId: string,
    public profile: OrdersProfileId = "general",
    private readonly withToken?: WithToken,
  ) {
    makeAutoObservable<CatalogStore, "businessId" | "withToken">(this, { withToken: false, businessId: false });
  }

  applyProfile(profile: OrdersProfileId) {
    this.profile = profile;
  }

  get salesProducts() {
    return this.published.filter(item => item.available).map(item => ({
      ...item, image: item.image && catalogImageUrl(item.image), gallery: item.gallery?.map(catalogImageUrl),
    }));
  }

  get hasPendingChanges() {
    return JSON.stringify(this.products) !== JSON.stringify(this.published);
  }

  get canEdit() {
    return Boolean(this.withToken && this.loaded && !this.loading && !this.saving && !this.conflict);
  }

  private apply(state: CatalogWorkspace) {
    this.version = state.version;
    this.draftVersion = state.draftVersion;
    this.products = state.draftProducts;
    this.published = state.products;
    this.folders = state.folders;
    this.fileLibrary = state.files;
    this.loaded = true;
    this.conflict = false;
  }

  async load() {
    if (this.loading || this.saving) return;
    this.loading = true;
    this.alertBanner = null;
    this.publishedSuccess = false;
    try {
      if (this.withToken) {
        const state = await this.withToken(token => catalogApi.get(this.businessId, token));
        runInAction(() => this.apply(state));
      } else {
        const shop = await catalogApi.storefront(this.businessId);
        runInAction(() => { this.published = shop.products; this.loaded = true; });
      }
    } catch {
      runInAction(() => {
        this.alertBanner = { tone: "error", message: "No se pudo cargar el catálogo. Vuelve a intentarlo." };
      });
    } finally {
      runInAction(() => { this.loading = false; });
    }
  }

  private async mutate<T>(request: (token: string) => Promise<T>, apply: (value: T) => void): Promise<boolean> {
    if (!this.canEdit || !this.withToken) return false;
    this.saving = true;
    this.alertBanner = null;
    this.publishedSuccess = false;
    try {
      const result = await this.withToken(request);
      runInAction(() => apply(result));
      return true;
    } catch (error) {
      runInAction(() => {
        const apiError = error instanceof PedidosOperationApiError ? error : null;
        this.conflict = apiError?.status === 409 && apiError.code !== "catalog-file-in-use";
        const message = this.conflict
          ? "Otra sesión cambió el catálogo. Recarga y revisa los cambios antes de volver a editar."
          : apiError?.code === "catalog-file-in-use"
            ? "Quita esta foto del borrador y de la publicación antes de eliminarla."
            : apiError?.status === 413 ? "El archivo o el catálogo supera el tamaño permitido."
            : apiError?.status === 400 ? "Revisa los datos y las imágenes del catálogo."
            : "No se pudo confirmar el cambio. Recarga el catálogo para comprobar el resultado.";
        this.alertBanner = { tone: "error", message };
      });
      return false;
    } finally {
      runInAction(() => { this.saving = false; });
    }
  }

  private save(products: CatalogProduct[], folders = this.folders) {
    const draft = { draftVersion: this.draftVersion, products, folders };
    return this.mutate(token => catalogApi.saveDraft(this.businessId, token, draft), state => {
      this.apply(state);
      this.alertBanner = { tone: "success", message: "Borrador guardado. Publica para actualizar la tienda." };
    });
  }

  addProduct(input: ProductInput) {
    return this.save([product(input), ...this.products]);
  }

  async updateProduct(id: string, patch: Partial<ProductInput>) {
    if (!this.products.some(item => item.id === id)) return false;
    return this.save(this.products.map(item => item.id === id ? product({ ...item, ...patch }, item) : item));
  }

  deleteProduct(id: string) {
    return this.save(this.products.filter(item => item.id !== id));
  }

  async toggleAvailable(id: string) {
    const item = this.products.find(entry => entry.id === id);
    return item ? this.updateProduct(id, { available: !item.available }) : false;
  }

  async bulkImport(input: string | ProductInput[]) {
    const items = typeof input === "string" ? parseCatalogBulkText(input) : input;
    if (!items.length) return false;
    return this.save([...items.map(item => product(item)), ...this.products]);
  }

  async loadDemoProducts() {
    const names = new Set(this.products.map(item => item.name.trim().toLowerCase()));
    const demo = createCatalogProductsForProfile(this.profile).filter(item => !names.has(item.name.trim().toLowerCase()));
    if (!demo.length) {
      this.alertBanner = { tone: "success", message: "Los productos de ejemplo ya están en tu catálogo." };
      return true;
    }
    return this.bulkImport(demo);
  }

  saveAndPublish() {
    const body = { version: this.version, draftVersion: this.draftVersion, products: this.products };
    return this.mutate(token => catalogApi.publish(this.businessId, token, body), state => {
      this.apply(state);
      this.publishedSuccess = true;
      this.alertBanner = { tone: "success", message: "Catálogo guardado y publicado correctamente." };
    });
  }

  addFolder(name: string) {
    return this.save(this.products, [...this.folders, name.trim()]);
  }

  addFile(file: File, folder: string) {
    return this.mutate(token => catalogApi.upload(this.businessId, token, file, folder), entry => {
      this.fileLibrary = [entry, ...this.fileLibrary];
    });
  }

  deleteFile(id: string) {
    return this.mutate(token => catalogApi.deleteFile(this.businessId, token, id), () => {
      this.fileLibrary = this.fileLibrary.filter(file => file.id !== id);
    });
  }

  async fileBlob(id: string) {
    if (!this.withToken) throw new Error("Administrator session required");
    return this.withToken(token => catalogApi.file(this.businessId, token, id));
  }

  dismissBanner() {
    this.alertBanner = null;
  }
}
