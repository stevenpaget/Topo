# Outcomes CSV

Each Topo year keeps its own outcome list (Outcomes tab → Import CSV / Export CSV). A new year can copy the classes and outcomes from an earlier year.

## Format

```
subject,strand,learning_outcome,code,description
Math 7,Number,Analyzes positive and negative numbers,M7.N1.1,Relates absolute value of positive and negative numbers to their positions on the number line.
```

- One row per specific outcome. `code` is required and must be unique.
- Cells containing commas, quotes or line breaks go in double quotes (a quote inside is doubled).
- Importing replaces the year's list. Codes already used on units stay on those units and are marked if they are no longer in the list.

## Prompt for turning a curriculum document into this CSV

> I need my curriculum outcomes turned into a CSV file for a classroom tool. I will paste (or attach) the curriculum document after this message.
>
> Make a CSV with exactly these columns in this order, with this header row:
> subject,strand,learning_outcome,code,description
>
> Rules:
> - One row per specific outcome (the smallest unit that gets assessed).
> - subject: one of these exactly: [list your subjects]. (If my subject isn't listed, use the closest one and tell me.)
> - strand: the strand, topic or unit heading the outcome sits under (for example "Number").
> - learning_outcome: the broader general or learning outcome the specific outcome belongs to, if the document has one. Leave blank if not.
> - code: the outcome's code as printed in the document (for example M7.N1.1). If it has none, make short unique codes in a consistent pattern.
> - description: the outcome wording from the document, unchanged.
> - Put any cell containing a comma in double quotes. Do not add commentary inside the file.
>
> Give me the CSV in a single code block so I can save it as a .csv file.
