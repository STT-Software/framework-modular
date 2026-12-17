import { PIPELINE_STAGES, type PipelineStageId } from './opportunity-types';
import { InvalidPedidosDataError } from './errors';

export interface PipelineStage {
  id: PipelineStageId;
  label: string;
  color: string;
}

export interface PipelineLayout {
  version: number;
  stages: PipelineStage[];
}

export function validateLayout(stages: PipelineStage[]): PipelineStage[] {
  const ids = new Set(stages.map(stage => stage.id));
  const labels = new Set<string>();
  const invalid = () => new InvalidPedidosDataError({ stages: ['Expected all five stages with unique names and valid colors'] });
  if (stages.length !== PIPELINE_STAGES.length || !PIPELINE_STAGES.every(id => ids.has(id))) throw invalid();
  return stages.map(({ id, label, color }) => {
    const name = label.trim().replace(/\s+/g, ' ');
    const key = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    if (!key || labels.has(key) || name.length > 36 || !/^#[\da-f]{6}$/i.test(color)) throw invalid();
    labels.add(key);
    return { id, label: name, color: color.toUpperCase() };
  });
}
