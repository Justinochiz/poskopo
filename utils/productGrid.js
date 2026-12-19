const MIN_CARD_WIDTH = 132;
const CARD_GAP = 6;
const MAX_COLUMNS = 6;

export const getProductGridColumns = (availableWidth) => {
  if (!Number.isFinite(availableWidth) || availableWidth <= 0) return 2;
  return Math.max(
    1,
    Math.min(
      MAX_COLUMNS,
      Math.floor((availableWidth + CARD_GAP) / (MIN_CARD_WIDTH + CARD_GAP))
    )
  );
};
