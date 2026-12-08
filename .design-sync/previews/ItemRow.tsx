import { ItemRow, PickPanel, Tag } from 'climbance'

// a module's subtopics on the shared two-line row: the next tag, the lessons
// on line 2 and the count due beside them only when one is due. The module
// page adds the passed check, which needs an icon the bundle does not carry

export const Subtopics = () => (
  <div className="rounded-lg bg-background p-4">
    <PickPanel>
      <ItemRow to="/knowledge/python/sequences" title="Lists and slices" top="3 of 3 passed" note="Lesson read" bottom={null} />
      <ItemRow to="/knowledge/python/functions" title="Functions and scope" top="2 of 3 passed" note="Questions only" bottom="3 due" />
      <ItemRow
        to="/knowledge/python/dicts"
        title="Dictionaries"
        badge={<Tag>next</Tag>}
        top="0 of 2 passed"
        note="Lesson to read · 4 min"
        bottom={null}
      />
      <ItemRow to="/knowledge/python/sets" title="Sets and what a membership test costs" top="1 of 2 passed" note="1 of 2 lessons read" bottom={null} />
    </PickPanel>
  </div>
)
