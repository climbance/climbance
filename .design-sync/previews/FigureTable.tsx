import { FigureTable } from 'climbance'

export const Corpus = () => (
  <FigureTable
    head={['', 'easy', 'medium', 'hard', 'retired', '']}
    rows={[
      { key: 'bs/lb', cells: ['binary-search / lower-bound', 4, 6, 2, 1, ''] },
      { key: 'bs/ans', cells: ['binary-search / search-on-answer', 2, 5, 3, 0, ''] },
      { key: 'sw/var', cells: ['sliding-window / variable-width', 3, 4, 0, 2, ''] },
      { key: 'dj/heap', cells: ['dijkstra / lazy-heap', 0, 2, 1, 0, 'gap'] },
      { key: 'uf/rank', cells: ['union-find / by-rank', 1, 0, 0, 0, 'optional'] },
    ]}
  />
)

export const Drafts = () => (
  <FigureTable
    head={['', 'drafts', 'oldest']}
    rows={[
      { key: 'screened', cells: ['screened', 3, '2 days'] },
      { key: 'referenced', cells: ['referenced', 1, '5 hours'] },
      { key: 'paced', cells: ['paced', 7, '11 days'] },
      { key: 'hardened', cells: ['hardened', 2, ''] },
    ]}
  />
)

export const Spend = () => (
  <FigureTable
    head={['', 'cost']}
    rows={[
      { key: 'generation', cells: ['generation', '$14.82'] },
      { key: 'difficulty', cells: ['difficulty', '$3.10'] },
      { key: 'classifier', cells: ['classifier', '$0.46'] },
    ]}
  />
)

export const Feedback = () => (
  <FigureTable
    head={['day', '', '']}
    rows={[
      {
        key: 'n1',
        cells: [
          'Fri 4 Dec',
          'web · sitting',
          <span key="n" className="whitespace-pre-wrap">
            The second sample case reads off the edge of the panel on a laptop.
          </span>,
        ],
      },
      {
        key: 'n2',
        cells: [
          'Thu 3 Dec',
          'native · knowledge',
          <span key="n" className="whitespace-pre-wrap">
            A question on dict ordering names Python 3.6 where 3.7 made it a guarantee.
          </span>,
        ],
      },
    ]}
  />
)
