import { Injectable } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Model, SchemaTypes } from 'mongoose';
import { ConfigurationConflict, type Configuration } from '../domain/configuration';
import { AgendamientoRepository } from '../domain/configuration.repository';

@Schema({ collection: 'agendamiento_configurations', versionKey: false })
export class AgendamientoConfigurationRecord {
  @Prop({ type: String, required: true })
  _id: string;
  @Prop({ type: SchemaTypes.Mixed, required: true })
  configuration: Configuration;
}

export const AgendamientoConfigurationSchema = SchemaFactory.createForClass(AgendamientoConfigurationRecord);

@Injectable()
export class MongoAgendamientoRepository implements AgendamientoRepository {
  constructor(
    @InjectModel(AgendamientoConfigurationRecord.name)
    private readonly model: Model<AgendamientoConfigurationRecord>,
  ) {}

  async find(businessId: string): Promise<Configuration | null> {
    const row = await this.model.findById(businessId).lean().exec();
    return row?.configuration ?? null;
  }

  async save(businessId: string, expectedRevision: number, configuration: Configuration): Promise<void> {
    if (expectedRevision === 0) {
      try {
        await this.model.create({ _id: businessId, configuration });
      } catch (error) {
        if ((error as { code?: number }).code === 11000) throw new ConfigurationConflict();
        throw error;
      }
      return;
    }
    const result = await this.model.updateOne(
      { _id: businessId, 'configuration.revision': expectedRevision },
      { $set: { configuration } },
    ).exec();
    if (!result.matchedCount) throw new ConfigurationConflict();
  }
}
