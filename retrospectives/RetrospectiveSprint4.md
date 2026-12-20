# RETROSPECTIVE Sprint 4 (Team 09)

The retrospective should include _at least_ the following
sections:

- [process measures](#process-measures)
- [quality measures](#quality-measures)
- [general assessment](#assessment)

## PROCESS MEASURES

### Macro statistics

- Number of stories committed vs done : 5 vs 5
- Total points committed vs done : 28 vs 28
- Nr of hours planned vs spent (as a team) : 80h vs 79h 32m

**Remember** a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed

### Detailed statistics

| Story                         | # Tasks | Points | Hours est. | Hours actual |
| ----------------------------- | ------- | ------ | ---------- | ------------ |
| _#0 Uncategorized Tasks_      | 13      | -      | 34h        | 37h 16m      |
| _#12 Monitor Occupancy_       | 13      | 5      | 8h 50m     | 7h 48m       |
| _#21 View Active Hikes_       | 13      | 5      | 9h         | 8h 28m       |
| _#22 Confirm Safe Arrival_    | 13      | 5      | 9h         | 8h 35m       |
| _#23 Register Party Members_  | 13      | 5      | 8h 55m     | 8h 15m       |
| _#24 Identify Overdue Hikers_ | 13      | 8      | 10h 15m    | 9h 10m       |
| _TOTAL_                       | 78      | 28     | 80h        | 79h 32m      |

- Hours per task <span style="color:red">per person</span> (average, standard deviation)

| Member          | # Tasks | Total spent | Avg per task (estimated) | Avg per task (spent) | Std dev (estimated) | Std dev (spent) |
| --------------- | ------- | ----------- | ------------------------ | -------------------- | ------------------- | --------------- |
| Beatrice Marana | 18      | 16h 5m      | 53m                      | 54m                  | 32m                 | 33m             |
| Davide Maugeri  | 20      | 18h         | 48m                      | 54m                  | 24m                 | 36m             |
| Elvin Sadikhov  | 21      | 14h 5m      | 46m                      | 40m                  | 27m                 | 27m             |
| Roki Rrotani    | 18      | 15h 52m     | 53m                      | 53m                  | 26m                 | 27m             |
| Stefano Arca    | 18      | 15h 30m     | 53m                      | 52m                  | 29m                 | 31m             |

Overall (all members, 95 tasks):

- Estimated: average 51m, standard deviation 28m
- Actual: average 50m, standard deviation 32m

- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent -1: 80h / 79h 32m − 1 = **+0.0059 (+0.59%)**

## QUALITY MEASURES

- Unit Testing:
  - Total hours estimated: 10h
  - Total hours spent: 8h 20m
  - Nr of automated unit test cases: 1,284 (621 frontend and 663 backend)
  - Coverage (unit tests):
    - Backend: 92.19% lines, 95.94% branches, 89.55% functions
    - Frontend: 77.69% lines, 73.59% branches, 71.2% functions
- Integration testing:
  - Total hours estimated: 5h
  - Total hours spent: 5h 3m
  - Nr of automated integration test cases: 567 (395 backend and 172 frontend)
- E2E testing:
  - Total hours estimated: 2h 30m
  - Total hours spent: 2h 25m
  - Nr of automated end-to-end test cases: 133
- Code review:
  - Total hours estimated: 4h 50m
  - Total hours spent: 4h 40m
- Technical Debt management:
  - Strategy adopted (summary): we kept the TD strategy defined in sprint 3 ([TD_strategy.md](../TD_strategy.md)), based on SonarCloud, which runs with all the backend and frontend tests on every pull request and on every push to `dev` and `main`. The main rules are:
    - **Clean as you code:** each story has two extra tasks, a SonarCloud check of the backend and of the frontend sub-PR, where the developer fixes the new issues before asking for review. The coverage of the new code (at least 80%) is checked on the story PR.
    - **Payback of the existing debt** on dedicated `td/...` branches and pull requests, following fixed priorities: High reliability issues first, then security, Medium reliability and maintainability.
    - **False positives** are marked on SonarCloud with a reason, after a second member agrees.
  - Work done in the sprint:
    - SonarCloud analysis and fixes of the backend and frontend of every sprint 4 story (10 tasks): all 20 sub-PRs analysed by SonarCloud passed the quality gate with 0 new bugs, 0 new vulnerabilities, 0 new code smells and 0.0% duplicated new lines;
    - the TD goal set for the end of sprint 4 (security and reliability rating at least B) was reached: `main` has rating A for reliability, security and maintainability, with 0 open issues.
  - Total hours estimated at sprint planning: 3h 30m
  - Total hours spent: 2h

## ASSESSMENT

- What caused your errors in estimation (if any)?

  Overall the estimation was accurate (80h estimated vs 79h 32m spent, +0.59%), but the error was not evenly distributed across tasks.
  Some tasks took much longer than planned: "Final check" (1h -> 2h 20m), "DB update and population" (1h -> 2h), "Prepare retrospective presentation" (1h 30m -> 1h 47m) and "Review documentation for DB and API" (1h -> 1h 20m).
  On the other hand, the SonarCloud tasks (3h 30m -> 2h) and the unit tests (10h -> 8h 20m) took less time than expected.
  At story level, all five stories took less time than estimated (46h -> 42h 16m), while the uncategorized tasks were underestimated (34h -> 37h 16m), mostly because of the final check, the DB update and the documentation review.

- What lessons did you learn (both positive and negative) in this sprint?
  - Positive:
    - With no open issues left from the previous sprint, we committed to five stories instead of four, and we completed all of them. This showed us that we can take on a bigger workload and still work well and meet our internal deadlines.
    - We also chose to finish all the stories before the last weekend of the sprint. This gave us time to update the Docker image without rushing, and it took into account that some members would not be available to work that weekend.
  - Negative:
    - Our code reviews were not accurate enough: some mistakes got past the review and had to be fixed afterwards. Reviews need more care, so that problems are caught before a story is merged.

- Which improvement goals set in the previous retrospective were you able to achieve?

  The goals set in the sprint 3 retrospective were:
  1. **Fewer but better scrum meetings:** fix the dates and times of 2 scrum meetings (instead of 3) at the sprint planning. Target: 2 out of 2 meetings held as planned (date, time and all 5 members present), at least 4 days apart.
  2. **Respect the internal deadlines:** set an internal deadline for each story at the sprint planning. Target: all stories merged into `dev` by their internal deadline, or at most one story closed no more than 2 days late.

  We achieved both goals:
  - **Goal 1:** we held 2 out of 2 scrum meetings as planned, with all 5 members present: scrum meeting 1 on 12/12 (10:30–11:00) and scrum meeting 2 on 17/12 (15:30–16:00), 5 days apart.
  - **Goal 2:** 4 out of 5 stories were merged into `dev` by their internal deadline (#24 "Identify overdue hikers" even one day early, on 16/12 instead of 17/12). Only #23 "Register party members" was merged one day late (16/12 instead of 15/12), because of a bug, which is within the target.

  | Story                       | Internal deadline | Merged into `dev` |
  | --------------------------- | ----------------- | ----------------- |
  | #22 Confirm safe arrival    | 15/12             | 15/12             |
  | #23 Register party members  | 15/12             | 16/12 (bug)       |
  | #12 Monitor occupancy       | 16/12             | 16/12             |
  | #21 View active hikes       | 16/12             | 16/12             |
  | #24 Identify overdue hikers | 17/12             | 16/12             |

- Which ones you were not able to achieve? Why?
  - None: both goals were reached. The only delay was #23, merged one day late because of a bug.

- Improvement goals for the next sprint and how to achieve them (technical tasks, team coordination, etc.)
  - **Better estimation of the technical debt tasks:** so far our estimates for the TD work have been quite far from the time we actually spent on it (in this sprint, 3h 30m estimated vs 2h spent).
    - Measure: estimation error of the TD tasks, as a percentage (hours estimated vs hours spent).
    - Target: an error of at most 5%.

- One thing you are proud of as a Team!!

  Over the sprints we got to know each other and learned to work together better, and the quality of our work went up as a result. We are especially proud of this because in the first two sprints we struggled a lot to coordinate and to meet our internal deadlines. The way we communicate has also improved a lot during the sprints: for example, we now discuss code reviews directly on GitHub instead of on Telegram. This way, all the information about a change is kept in one place, in order and easy to find, instead of being lost in the chat.