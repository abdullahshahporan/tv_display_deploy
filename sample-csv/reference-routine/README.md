# Reference timetable test data

This five-file set reproduces the 23 timetable entries in the supplied 4th Year 1st Term, Section A photograph, session 2024-2025.

Import in this order:

1. `01-teachers.csv` in Teacher Info.
2. `02-courses.csv` in Course List.
3. `03-rooms.csv` in Room Info.
4. `05-teacher-course.csv` in Teacher & Course.
5. `04-class-routine.csv` in Class Routine.

Teacher full names and contact numbers, course titles/credits, and room blocks/floors are **demo values**, because those details are absent from the photograph. Replace them with department information before using this set as real data. Short codes, course codes, groups, class times and room mapping follow the reference.

Parallel classes use separate rows with the same day/time/section, each with its own course, room, group label and teachers. Multiple teachers for one class use slash-separated short codes. CSE 4000 uses `Supervisor`, with blank Teacher Short Code and Room; it needs no Teacher & Course assignment.

The importer skips exact repeats. It reports conflicting teacher/room assignments and does not silently overwrite an existing labeled class. Review results after import.
