# PrepPal backend: low-level design

How the server is put together, how it behaves under heavy load, and why. For the product overview, see the [README](../README.md).

## Structure

| Layer | Folder | Job |
|---|---|---|
| Routes | `server/routes` | Match a URL to middleware and a controller |
| Middleware | `server/middlewares` | Login checks, rate limits, overload protection |
| Controllers | `server/controllers` | Read the request, send the response |
| Services | `server/services` | Business rules shared by several controllers |
| Models | `server/models` | Data shape and indexes |
| Utilities | `server/utils` | Cache, job queue, email, uploads, shutdown |

Only enrollment has a service so far, because three code paths needed it. Other controllers talk to the models directly.

## Path of a request

```mermaid
flowchart LR
    V[Visitor] --> C[CORS]
    C --> H{Health check?}
    H -- yes --> HR[Answer at once]
    H -- no --> S{Too many requests<br/>in progress?}
    S -- yes --> E503[503, retry in 2s]
    S -- no --> R{Over the<br/>rate limit?}
    R -- yes --> E429[429]
    R -- no --> A[Login and role check]
    A --> K[Controller]
    K --> Q{Cached?}
    Q -- yes --> OK[Response]
    Q -- no --> D[(MongoDB)] --> OK
    K -. email .-> J[Job queue] -.-> G[SendGrid]
```

Excess traffic is rejected before the body is parsed or the database is used, so saying no stays cheap.

## Main classes and modules

```mermaid
classDiagram
    class JobQueue {
        +concurrency
        +maxSize
        +maxAttempts
        +size
        +add(job) boolean
        +drain(timeoutMs) Promise
    }
    class mailSender {
        +mailSender(email, title, body) boolean
    }
    class enrollmentService {
        +enrollInCourses(userId, courseIds)
    }
    class cache {
        +cachedJson(key, load)
        +clearCache()
    }
    class gracefulShutdown {
        +setupGracefulShutdown(server)
        +isShuttingDown() boolean
    }
    mailSender --> JobQueue : queues on
    enrollmentService --> mailSender : confirms by email
    gracefulShutdown --> JobQueue : drains
```

## Data model

```mermaid
erDiagram
    USER ||--|| PROFILE : has
    USER }o--o{ COURSE : "enrolls in"
    USER ||--o{ COURSE : teaches
    CATEGORY ||--o{ COURSE : groups
    COURSE ||--o{ SECTION : contains
    SECTION ||--o{ SUBSECTION : contains
    COURSE ||--o{ RATING : receives
    USER ||--o{ RATING : writes
    USER ||--o{ COURSE_PROGRESS : tracks
    COURSE ||--o{ COURSE_PROGRESS : "tracked by"
```

| Collection | Index | Used for |
|---|---|---|
| users | `email`, `token` | Login, signup, password reset |
| otps | `email + createdAt`, `otp`, `createdAt` (expires after 5 min) | OTP checks |
| courses | `instructor + createdAt`, `status` | Instructor pages, course lists |
| courseprogresses | `userId + courseID` | Progress |
| ratingandreviews | `course`, `user + course`, `rating` | Reviews |

## Enrollment

Enrollment updates three collections. MongoDB transactions need a replica set, so each step is safe to repeat instead.

```mermaid
sequenceDiagram
    participant S as Student
    participant E as enrollmentService
    participant DB as MongoDB
    participant Q as Job queue
    S->>E: Buy (possibly a double click)
    E->>DB: Find the course
    E->>DB: Get or create progress
    E->>DB: Add course to student ($addToSet)
    E->>DB: Add student to course, only if absent
    alt this request added the student
        E->>Q: Queue confirmation email
    end
    E-->>S: Enrolled
```

- Repeated or simultaneous requests enroll the student once and send one email.
- If the server stops halfway, buying again completes the enrollment.

## Load management

| Protection | Behavior | Where |
|---|---|---|
| Overload | Above `MAX_IN_FLIGHT` requests at once, answer 503 immediately | `middlewares/loadShedding.js` |
| Rate limits | See the next table | `middlewares/rateLimiters.js` |
| Cache | Categories, catalog pages and reviews kept for 60 seconds, cleared when an edit changes them. Simultaneous misses share one query | `utils/cache.js` |
| Email queue | 5 at a time, at most 1,000 unfinished, 3 attempts with growing delays. Permanent errors are not retried | `utils/jobQueue.js` |
| Database | Limited connections; gives up after 5 seconds when unreachable | `config/database.js` |
| Shutdown | Finishes current requests and queued emails before exiting | `utils/gracefulShutdown.js` |

| Endpoint | Limit | Counted by |
|---|---|---|
| Login | 10 failures per 15 min | Email |
| Send OTP, password reset email | 5 each per 15 min | Email |
| Signup | 10 per 15 min | Email |
| Contact form | 30 per 15 min | IP address |
| Everything | 1,200 per minute | IP address |

Account limits use the email because students on one campus often share an IP address. The downside is that someone who deliberately fails 10 logins can lock that account's login for up to 15 minutes.

### Measured effect

400 simultaneous users on the course details page, on one laptop that also ran the database and the test client. One run; a second run gave similar times with the limit and slower ones without it:

| | No limit | `MAX_IN_FLIGHT=50` |
|---|---|---|
| Typical successful response | 3.0 s | 0.5 s |
| 95% of successful responses within | 4.4 s | 0.9 s |
| Successful responses in about 8 s | 1,162 | 953 |
| Told to retry (503) | 0 | 1,772 |

The limit doesn't add capacity. It keeps the server responsive and asks the rest to retry. The default is 100; tune it on the real host.

## Health checks

- `GET /health`: the process is running.
- `GET /ready`: the database is connected and the server isn't shutting down. Use this one for the host's health check.

## Settings

All are optional environment variables, read in `server/config/limits.js`.

| Variable | Default | Meaning |
|---|---|---|
| `MAX_IN_FLIGHT` | 100 | Requests handled at once |
| `RATE_LIMIT_PER_MINUTE` | 1200 | Requests per IP address per minute |
| `TRUST_PROXY_HOPS` | 1 | Proxies in front of the server |
| `DB_POOL_SIZE` | 50 | MongoDB connections per process |
| `SHUTDOWN_TIMEOUT_MS` | 10000 | Wait for requests, then for emails, when stopping |

On Render, the server reads the visitor's address from `CF-Connecting-IP`, or else the first `X-Forwarded-For` entry, so `TRUST_PROXY_HOPS` doesn't affect rate limits there. The fallback can be faked, which would only bypass the two IP-based limits, not the account limits.

On other hosts, `TRUST_PROXY_HOPS` must match the number of proxies. If it is too low, all visitors look like one IP address and share a limit. If it is too high, visitors can fake their address.

Render allows 30 seconds between the stop signal and a forced stop by default. The two shutdown waits take at most 22 seconds in total.

## Running more than one server

The cache, rate limits and email queue live in each process's memory. This costs nothing and suits a single server. With several servers:

- Rate limits apply per server, so the real limit is multiplied.
- Cached pages can be up to 60 seconds old on the other servers.
- Queued emails are lost if a process crashes.

At that point, move all three to Redis. `cachedJson`, `mailSender` and the limiters keep their interfaces, so controllers don't change.

## Known limits

- `studentsEnrolled` is an array on the course and is sent with course details. It gets slow with many thousands of students per course; a separate enrollments collection would fix that.
- `purchaseDirectly` enrolls without payment, for the demo.
- `verifyPayment` trusts the course list sent by the browser. Before taking real payments, save the courses with the Razorpay order and enroll only in those.
