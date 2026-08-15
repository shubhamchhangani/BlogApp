"use client";

import { Toggle } from "@/components/ui/toggle";
import { MAX_TOPICS_PER_POST, TOPIC_CATEGORIES, TOPICS } from "@/lib/topics";
import { cn } from "@/lib/utils";

/** Chip picker for the curated topic taxonomy (docs/01-frontend-design-doc.md
 * §15: "a chip picker in the editor, alongside the existing ticker-tag
 * input, not a free-text field" — curator-controlled categories, not
 * user-invented ones). All 20 topics render inline, grouped by category,
 * rather than hidden behind a search/combobox — at this size a browsable
 * grid is more discoverable than a filtered list, and matches how the
 * design doc's own reference table presents the taxonomy. */
export function TopicPicker({ selected, onChange }: { selected: string[]; onChange: (topics: string[]) => void }) {
  const atLimit = selected.length >= MAX_TOPICS_PER_POST;

  const toggle = (topicId: string) => {
    if (selected.includes(topicId)) {
      onChange(selected.filter((t) => t !== topicId));
    } else if (!atLimit) {
      onChange([...selected, topicId]);
    }
  };

  return (
    <div className="grid gap-3">
      {TOPIC_CATEGORIES.map((category) => {
        const topicsInCategory = TOPICS.filter((t) => t.category === category);
        return (
          <div key={category}>
            <p className="text-xs font-medium opacity-50">{category}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {topicsInCategory.map((topic) => {
                const isSelected = selected.includes(topic.topic_id);
                return (
                  <Toggle
                    key={topic.topic_id}
                    pressed={isSelected}
                    onPressedChange={() => toggle(topic.topic_id)}
                    disabled={!isSelected && atLimit}
                    size="sm"
                    variant="outline"
                    className={cn("h-7 rounded-full px-3 text-xs", isSelected && "bg-primary text-primary-foreground")}
                  >
                    {topic.name}
                  </Toggle>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
