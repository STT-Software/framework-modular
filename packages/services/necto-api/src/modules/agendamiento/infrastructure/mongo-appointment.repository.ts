import { Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Model, SchemaTypes } from 'mongoose';
import { AgendaError, OPEN_STATUSES, RELEASED_STATUSES, minute, type Appointment } from '../domain/appointment';
import { AppointmentRepository, type PublicBookingRecord } from '../domain/appointment.repository';

type AppointmentDetails = Omit<Appointment, 'id' | 'businessId' | 'professionalId' | 'date' | 'revision'>;

@Schema({ collection: 'agendamiento_appointments', versionKey: false })
export class AppointmentRecord {
  @Prop({ type: String, required: true })
  _id: string;
  @Prop({ type: String, required: true })
  businessId: string;
  @Prop({ type: String, required: true })
  professionalId: string;
  @Prop({ type: String, required: true })
  date: string;
  @Prop({ type: Number, required: true })
  revision: number;
  @Prop({ type: SchemaTypes.Mixed, required: true })
  details: AppointmentDetails;
  @Prop({ type: [Number], default: [] })
  reservedMinutes: number[];
  @Prop({ type: SchemaTypes.Mixed, immutable: true })
  publicBooking?: PublicBookingRecord;
}

export const AppointmentSchema = SchemaFactory.createForClass(AppointmentRecord);
AppointmentSchema.index(
  { businessId: 1, 'publicBooking.key': 1 },
  { unique: true, partialFilterExpression: { 'publicBooking.key': { $type: 'string' } } },
);
AppointmentSchema.index({ businessId: 1, date: 1, professionalId: 1 });
AppointmentSchema.index(
  { businessId: 1, professionalId: 1, date: 1, reservedMinutes: 1 },
  { unique: true, partialFilterExpression: { 'reservedMinutes.0': { $exists: true } } },
);

function toRecord({ id, businessId, professionalId, date, revision, ...details }: Appointment): AppointmentRecord {
  const start = minute(details.time);
  const reservedMinutes = RELEASED_STATUSES.includes(details.status)
    ? []
    : Array.from({ length: details.durationMinutes }, (_, offset) => start + offset);
  return { _id: id, businessId, professionalId, date, revision, details, reservedMinutes };
}

function toAppointment(row: AppointmentRecord): Appointment {
  return { ...row.details, id: row._id, businessId: row.businessId, professionalId: row.professionalId, date: row.date, revision: row.revision };
}

function isDuplicate(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

const occupied = () => new AgendaError('conflict', 'appointment-overlap', 'The professional already has an appointment in this block');

@Injectable()
export class MongoAppointmentRepository implements AppointmentRepository, OnModuleInit {
  constructor(@InjectModel(AppointmentRecord.name) private readonly model: Model<AppointmentRecord>) {}

  async onModuleInit(): Promise<void> {
    await this.model.init();
    await this.model.updateMany(
      { 'details.status': 'no_show', 'reservedMinutes.0': { $exists: true } },
      { $set: { reservedMinutes: [] } },
    ).exec();
  }

  async list(businessId: string, from: string, to: string, professionalIds?: readonly string[]): Promise<Appointment[]> {
    const query = { businessId, date: { $gte: from, $lte: to }, ...(professionalIds && { professionalId: { $in: professionalIds } }) };
    const rows = await this.model.find(query).sort({ date: 1, 'details.time': 1, _id: 1 }).lean().exec();
    return rows.map(toAppointment);
  }

  async listOpenFrom(businessId: string, from: string, professionalIds: readonly string[]): Promise<Appointment[]> {
    const rows = await this.model.find({
      businessId, date: { $gte: from }, professionalId: { $in: professionalIds }, 'details.status': { $in: OPEN_STATUSES },
    }).lean().exec();
    return rows.map(toAppointment);
  }

  async find(businessId: string, id: string): Promise<Appointment | null> {
    const row = await this.model.findOne({ _id: id, businessId }).lean().exec();
    return row ? toAppointment(row) : null;
  }

  async findPublicBooking(businessId: string, key: string): Promise<PublicBookingRecord | null> {
    const row = await this.model.findOne({ businessId, 'publicBooking.key': key }).select('publicBooking').lean().exec();
    return row?.publicBooking ?? null;
  }

  async insert(appointment: Appointment, publicBooking?: PublicBookingRecord): Promise<Appointment> {
    try {
      await this.model.create({ ...toRecord(appointment), publicBooking });
      return appointment;
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      const previous = await this.find(appointment.businessId, appointment.id);
      if (previous?.createdBy === appointment.createdBy && previous.professionalId === appointment.professionalId &&
        previous.date === appointment.date && previous.time === appointment.time && previous.durationMinutes === appointment.durationMinutes &&
        previous.clientName === appointment.clientName && previous.clientPhone === appointment.clientPhone && previous.service === appointment.service &&
        previous.notes === appointment.notes && previous.modality === appointment.modality) return previous;
      throw occupied();
    }
  }

  async replace(appointment: Appointment, expectedRevision: number): Promise<Appointment> {
    const { _id, ...record } = toRecord(appointment);
    try {
      const result = await this.model.updateOne(
        { _id, businessId: appointment.businessId, revision: expectedRevision },
        { $set: record },
      ).exec();
      if (!result.matchedCount) throw new AgendaError('conflict', 'stale-appointment', 'Reload this appointment');
      return appointment;
    } catch (error) {
      if (isDuplicate(error)) throw occupied();
      throw error;
    }
  }
}
