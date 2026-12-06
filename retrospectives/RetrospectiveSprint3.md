# RETROSPECTIVE Sprint 3 (Team 09)

The retrospective should include _at least_ the following
sections:

- [process measures](#process-measures)
- [quality measures](#quality-measures)
- [general assessment](#assessment)

## PROCESS MEASURES

### Macro statistics

- Number of stories committed vs done : 4 vs 4
- Total points committed vs done : 29 vs 29
- Nr of hours planned vs spent (as a team) : 80h vs 81h 37m

**Remember** a story is done ONLY if it fits the Definition of Done:

- Unit Tests passing
- Code review completed
- Code present on VCS
- End-to-End tests performed

### Detailed statistics

| Story                         | # Tasks | Points | Hours est. | Hours actual |
| ----------------------------- | ------- | ------ | ---------- | ------------ |
| _#0 Uncategorized Tasks_      | 17      | -      | 43h 30m    | 44h 40m      |
| _#9 Repeat a weekly schedule_ | 13      | 8      | 9h         | 10h 40m      |
| _#10 Define menus_            | 13      | 8      | 9h 30m     | 8h 50m       |
| _#11 View meal details_       | 13      | 5      | 8h 30m     | 7h 2m        |
| _#20 Register a hike_         | 12      | 8      | 9h 30m     | 10h 25m      |
| _TOTAL_                       | 68      | 29     | 80h        | 81h 37m      |

- Hours per task <span style="color:red">per person</span> (average, standard deviation)

| Member          | # Tasks | Total spent | Avg per task (estimated) | Avg per task (spent) | Std dev (estimated) | Std dev (spent) |
| --------------- | ------- | ----------- | ------------------------ | -------------------- | ------------------- | --------------- |
| Beatrice Marana | 16      | 18h 10m     | 1h                       | 1h 8m                | 34m                 | 37m             |
| Davide Maugeri  | 19      | 16h 25m     | 51m                      | 52m                  | 29m                 | 32m             |
| Elvin Sadikhov  | 20      | 14h 50m     | 48m                      | 44m                  | 31m                 | 32m             |
| Roki Rrotani    | 18      | 16h 32m     | 53m                      | 55m                  | 31m                 | 33m             |
| Stefano Arca    | 18      | 15h 40m     | 53m                      | 52m                  | 31m                 | 36m             |

Overall (all members, 91 tasks):

- Estimated: average 53m, standard deviation 31m
- Actual: average 54m, standard deviation 35m

- Total task estimation error ratio: sum of total hours estimation / sum of total hours spent -1: 80h / 81h 37m − 1 = **−0.0198 (−1.98%)**

## QUALITY MEASURES

- Unit Testing:
  - Total hours estimated: 7h 30m
  - Total hours spent: 6h 10m
  - Nr of automated unit test cases: 852 (346 frontend and 506 backend)
  - Coverage (unit tests):
    - Backend: 90.0% lines, 95.1% branches, 86.7% functions
    - Frontend: 74.3% lines, 71.1% branches, 70.1% functions
- Integration testing:
  - Total hours estimated: 4h
  - Total hours spent: 4h 15m
  - Nr of automated integration test cases: 369
- E2E testing:
  - Total hours estimated: 2h
  - Total hours spent: 1h 45m
  - Nr of automated end-to-end test cases: 86
- Code review:
  - Total hours estimated: 4h
  - Total hours spent: 4h
- Technical Debt management:
  - Strategy adopted (summary): we defined a TD strategy at the start of the sprint ([TD_strategy.md](../TD_strategy.md)), based on SonarCloud, which runs with all the backend and frontend tests on every pull request and on every push to `dev` and `main`. The main rules are:
    - **Clean as you code:** each story has two extra tasks of 30 minutes each, a SonarCloud check of the backend and of the frontend sub-PR, where the developer fixes the new issues before asking for review. The coverage of the new code (at least 80%) is checked on the story PR.
    - **Payback of the existing debt** of sprints 1 and 2, on dedicated `td/...` branches and pull requests, following fixed priorities: High reliability issues first, then security, Medium reliability and maintainability.
    - **False positives** are marked on SonarCloud with a reason, after a second member agrees.
  - Work done in the sprint:
    - SonarCloud analysis with backend and frontend coverage added to the CI;
    - backend payback;
    - frontend payback;
    - unhandled promises in the `node:test` suites marked with `void`;
    - SonarCloud issues of the sprint 3 stories fixed on the story branches.
  - Total hours estimated at sprint planning: 12h
  - Total hours spent: 11h 15m

## ASSESSMENT

- What caused your errors in estimation (if any)?

  Overall the estimation was accurate (80h estimated vs 81h 37m spent, −1.98%), but the error was not evenly distributed across stories and tasks.
  Stories #9 "Repeat a weekly schedule" (9h -> 10h 40m) and #20 "Register a hike" (9h 30m -> 10h 25m) took longer than expected, mostly in the implementation tasks, while #10 and #11 were overestimated.
  Bug fixing and TD work were underestimated: fixing the cancel booking and allergy issues and the frontend SonarCloud fixes required more time than planned, because the existing code had to be understood and retested.
  On the other hand, tests (unit 7h 30m -> 6h 10m) and several SonarCloud tasks took less time than expected, thanks to the shared test helpers and the experience of the previous sprints.

- What lessons did you learn (both positive and negative) in this sprint?
  - Positive:
    - Defining a TD strategy at the start of the sprint, with a SonarCloud check in every story, made us fix the issues while writing the code instead of collecting them for later.
    - Even if we did not follow the internal deadlines strictly, we were able to adapt the work during the sprint and to finish all four stories in time.
  - Negative:
    - Three scrum meetings per sprint were too many to organize, because our schedules are very different.

- Which improvement goals set in the previous retrospective were you able to achieve?

  The goals set in the sprint 2 retrospective were:
  1. Organize the scrum meetings better, fixing the dates and times of all the scrum meetings at the sprint planning.
  2. Keep the good practices of sprint 2: pull requests for every change, 2–3 people per task and respect of the internal deadlines.

  We partly achieved the second goal: every change went through a pull request, and each task was assigned to 2–3 people.

- Which ones you were not able to achieve? Why?
  - Goal 1: the dates of the scrum meetings were not fixed at the planning, and with our different schedules it was hard to agree on three meetings.
  - The internal deadlines of goal 2 were not followed strictly, but this did not block anyone.

- Improvement goals for the next sprint and how to achieve them (technical tasks, team coordination, etc.)
  - **Fewer but better scrum meetings.** At the sprint planning we fix the dates and times of 2 scrum meetings instead of 3.
    - Measure: number of meetings held on the planned date with at least 4 out of 5 members, share of hours spent in meetings (effort by work type in the Jira Time Report), and time in state of issues waiting for review.
    - Target: 2 out of 2 meetings held as planned, meeting hours lower than in sprint 3, and no issue waiting in review for more than 2 days.
  - **Respect the internal deadlines.** At the sprint planning we set an internal deadline for each story.
    - Measure: number of stories completed (merged into `dev`) by their internal deadline, and delay of the late stories (in days).
    - Target: all stories completed by their internal deadline, or at most one story closed no more than 2 days late.

- One thing you are proud of as a Team!!

  The quality of our code. With the TD strategy we started this sprint from a SonarCloud analysis with a failed quality gate and 73 open issues. We end it with the quality gate passed.
