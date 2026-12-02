import { Injectable } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Model, SchemaTypes } from 'mongoose';
import { ConfigurationConflict, STEPS, type Configuration } from '../domain/configuration';
import { AgendamientoRepository } from '../domain/configuration.repository';

type StoredConfiguration = Omit<Configuration, 'currentStep' | 'visitedSteps'> & {
  currentStep: string;
  visitedSteps: string[];
};

@Schema({ collection: 'agendamiento_configurations', versionKey: false })
export class AgendamientoConfigurationRecord {
  @Prop({ type: String, required: true })
  _id: string;
  @Prop({ type: SchemaTypes.Mixed, required: true })
  configuration: StoredConfiguration;
}

export const AgendamientoConfigurationSchema = SchemaFactory.createForClass(AgendamientoConfigurationRecord);
AgendamientoConfigurationSchema.index({ 'configuration.operators.email': 1 });

@Injectable()
export class MongoAgendamientoRepository implements AgendamientoRepository {
  constructor(
    @InjectModel(AgendamientoConfigurationRecord.name)
    private readonly model: Model<AgendamientoConfigurationRecord>,
  ) {}

  async find(businessId: string): Promise<Configuration | null> {
    const row = await this.model.findById(businessId).lean().exec();
    if (!row) return null;
    const configuration = row.configuration;
    // Drafts saved before the wizard was shortened can still contain retired steps.
    return {
      ...configuration,
      currentStep: STEPS.find(step => step === configuration.currentStep) ?? STEPS[0],
      visitedSteps: STEPS.filter(step => configuration.visitedSteps.includes(step)),
    };
  }

  async businessIdsForOperator(email: string): Promise<string[]> {
    const rows = await this.model.find({ 'configuration.operators.email': email }).select('_id').lean().exec();
    return rows.map(row => row._id);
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
