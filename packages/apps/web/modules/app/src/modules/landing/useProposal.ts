import { useEffect, useState } from "react";
import { readProposalModules, saveProposalModules } from "./commercialData";
import type { LandingModuleId } from "./previewData";

export function useProposal() {
  const [selection, setSelection] = useState(readProposalModules);

  useEffect(() => {
    saveProposalModules(selection);
  }, [selection]);

  function setIncluded(id: LandingModuleId, included: boolean) {
    setSelection(current => {
      if (included === current.includes(id)) return current;
      return included ? [...current, id] : current.filter(item => item !== id);
    });
  }

  return { selection, setIncluded };
}

export type Proposal = ReturnType<typeof useProposal>;
