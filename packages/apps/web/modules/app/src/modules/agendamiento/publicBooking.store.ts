import { makeAutoObservable, runInAction } from "mobx";
import { WEEK } from "./configuration";
import { PublicBookingError, publicBookingApi, type BookingModality, type BookingReceipt, type PublicCalendar } from "./publicBookingApi";

function todayIn(timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const { year, month, day } = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${year}-${month}-${day}`;
}

function message(error: unknown) {
  if (error instanceof PublicBookingError) {
    if (error.status === 429) return "Hay demasiadas solicitudes. Espera un minuto e inténtalo de nuevo.";
    if (error.code === "agenda-invalid-modality" || error.code === "agenda-professional-not-found") {
      return "El negocio cambió su configuración. Vuelve a abrir el enlace para ver las opciones actuales.";
    }
    if (error.status === 400) return "Revisa los datos de la cita y vuelve a intentarlo.";
  }
  return "No pudimos conectar con la agenda. Revisa tu conexión e inténtalo de nuevo.";
}

const emptyFields = () => ({ clientName: "", clientPhone: "", service: "", notes: "" });

export class PublicBookingStore {
  phase: "loading" | "ready" | "unavailable" | "error" | "success" = "loading";
  calendar: PublicCalendar | null = null;
  receipt: BookingReceipt | null = null;
  professionalId = "";
  today = "";
  date = "";
  time = "";
  times: string[] = [];
  modality: BookingModality = "in_person";
  fields = emptyFields();
  error = "";
  slotsError = "";
  loadingSlots = false;
  sending = false;
  private revision = 0;
  private opening = false;

  constructor(private readonly businessId: string) {
    makeAutoObservable(this, {}, { autoBind: true });
  }

  get professional() {
    return this.calendar?.professionals.find(person => person.id === this.professionalId);
  }

  async load() {
    if (this.opening || this.sending) return;
    this.opening = true;
    this.phase = "loading";
    this.error = "";
    try {
      const calendar = await publicBookingApi.open(this.businessId);
      runInAction(() => {
        this.calendar = calendar;
        this.today = todayIn(calendar.timezone);
        this.date = this.today;
        this.professionalId = calendar.professionals[0].id;
        this.modality = calendar.rules.modality === "virtual" ? "virtual" : "in_person";
        this.phase = "ready";
        this.receipt = null;
        this.fields = emptyFields();
        // Start on a working day. Use UTC arithmetic on the business's local calendar date.
        const day = new Date(this.today + "T00:00:00Z");
        for (let i = 0; i < 7; i++) {
          if (this.professional?.days.includes(WEEK[(day.getUTCDay() + 6) % 7])) {
            this.date = day.toISOString().slice(0, 10);
            break;
          }
          day.setUTCDate(day.getUTCDate() + 1);
        }
      });
      await this.refreshSlots();
    } catch (error) {
      runInAction(() => {
        this.phase = error instanceof PublicBookingError && error.status === 404 ? "unavailable" : "error";
        this.error = message(error);
      });
    } finally {
      runInAction(() => { this.opening = false; });
    }
  }

  async choose(professionalId: string, date: string) {
    if (this.sending || this.phase !== "ready") return;
    this.professionalId = professionalId;
    this.date = date;
    this.error = "";
    await this.refreshSlots();
  }

  async refreshSlots() {
    const revision = ++this.revision;
    this.time = "";
    this.times = [];
    this.slotsError = "";
    this.loadingSlots = false;
    if (!this.date || this.date < this.today || !this.professional) return;
    this.loadingSlots = true;
    try {
      const times = await publicBookingApi.slots(this.businessId, this.professionalId, this.date);
      if (revision === this.revision) runInAction(() => { this.times = times; });
    } catch (error) {
      if (revision !== this.revision) return;
      runInAction(() => {
        if (error instanceof PublicBookingError && error.status === 404) this.phase = "unavailable";
        else this.slotsError = message(error);
      });
    } finally {
      if (revision === this.revision) runInAction(() => { this.loadingSlots = false; });
    }
  }

  selectTime(value: string) {
    if (this.sending || !this.times.includes(value)) return;
    this.time = value;
    this.error = "";
  }

  update(field: keyof typeof this.fields, value: string) {
    if (!this.sending) this.fields[field] = value;
  }

  selectModality(value: BookingModality) {
    if (!this.sending && this.calendar?.rules.modality === "both") this.modality = value;
  }

  get canSubmit() {
    return this.phase === "ready" && !this.sending && !this.loadingSlots && this.times.includes(this.time);
  }

  async submit() {
    if (!this.canSubmit) return;
    const { clientName, clientPhone, service, notes } = this.fields;
    const phone = clientPhone.trim().replace(/[ ()-]/g, "");
    if (!clientName.trim() || !service.trim() || !/^\+?\d{7,15}$/.test(phone)) {
      this.error = "Ingresa tu nombre, el servicio y un teléfono de 7 a 15 dígitos.";
      return;
    }
    this.sending = true;
    this.error = "";
    try {
      const receipt = await publicBookingApi.create(this.businessId, {
        professionalId: this.professionalId, date: this.date, time: this.time, modality: this.modality,
        clientName: clientName.trim(), clientPhone: phone, service: service.trim(), ...(notes.trim() && { notes: notes.trim() }),
      });
      runInAction(() => {
        this.receipt = receipt;
        this.fields = emptyFields();
        this.phase = "success";
      });
    } catch (error) {
      if (error instanceof PublicBookingError && (error.status === 409 || error.code === "agenda-invalid-slot")) {
        runInAction(() => { this.error = "Ese horario ya no está disponible. Elige otra hora. Conservamos tus datos."; });
        await this.refreshSlots();
      } else {
        runInAction(() => {
          if (error instanceof PublicBookingError && error.status === 404) this.phase = "unavailable";
          else this.error = message(error);
        });
      }
    } finally {
      runInAction(() => { this.sending = false; });
    }
  }
}
