// Composed positions. Each side to move has exactly one mate in one.
export const puzzles = [
  '8/Q4p2/3p4/1R6/8/8/4K1P1/2k5 w - - 0 1',
  '4r3/1P6/8/8/Pr6/8/5r2/K5k1 b - - 0 1',
  '7K/B7/8/8/8/Q7/2p2p2/1k3N2 w - - 0 1',
  '8/5P2/Pp6/8/8/Kbk5/7b/8 b - - 0 1',
  '4k3/2P4K/2Np4/4p3/8/8/5R2/8 w - - 0 1',
  '8/p7/8/6Pq/8/k4P2/1r6/K7 b - - 0 1',
  '4R3/8/2p5/8/3p2P1/K7/5Q2/3k4 w - - 0 1',
  '8/1P6/8/8/4n3/2p2n1k/7P/7K b - - 0 1',
  'B7/1p3B2/8/8/K7/Qp6/8/1k6 w - - 0 1',
  '8/1b6/P1q4b/8/8/1P6/8/3K1k2 b - - 0 1',
  '8/2p2B2/p7/7R/8/4R3/7K/5k2 w - - 0 1',
  '1R6/6P1/8/5Q2/8/2p5/k2p4/6K1 w - - 0 1',
  '8/8/4q3/3k2PK/6r1/3n4/7P/8 b - - 0 1',
  '8/Rp6/1K6/8/1R6/6Q1/p7/7k w - - 0 1',
  '5b2/8/5k2/7K/6PP/4b3/8/1b6 b - - 0 1',
];

export function dailyPosition(now = Date.now()) {
  const day = Math.floor(now / 86400000);
  return puzzles[((day % puzzles.length) + puzzles.length) % puzzles.length];
}
