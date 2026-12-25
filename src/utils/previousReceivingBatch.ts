export interface PreviousReceivingBatch {
  batchNumber: string;
  manufactureDate: string | null;
  expiryDate: string | null;
  status: string;
  expired: boolean;
}

interface BatchEntryFields {
  batchNumber: string;
  manufactureDate: string;
  expiryDate: string;
}

/** Copy only printed lot identification; never wholesale rate, GST, discount, MRP, or quantity. */
export function applyPreviousReceivingBatch<T extends BatchEntryFields>(draft: T, choice: PreviousReceivingBatch): T {
  return {
    ...draft,
    batchNumber: choice.batchNumber,
    manufactureDate: choice.manufactureDate || '',
    expiryDate: choice.expiryDate || '',
  };
}

/** When typing a different lot, clear only dates inherited from the previous choice. */
export function editReceivingBatchNumber<T extends BatchEntryFields>(
  draft: T, value: string, previous: PreviousReceivingBatch | null,
): T {
  const changedLot = previous && draft.batchNumber === previous.batchNumber && value.trim() !== previous.batchNumber;
  return {
    ...draft,
    batchNumber: value,
    manufactureDate: changedLot && draft.manufactureDate === (previous.manufactureDate || '') ? '' : draft.manufactureDate,
    expiryDate: changedLot && draft.expiryDate === (previous.expiryDate || '') ? '' : draft.expiryDate,
  };
}
