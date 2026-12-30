# Project Principles

1. Stream data where you can
2. Smooth experience


## Diagram

```mermaid
flowchart TD
    subgraph local["Your local computer (the server could be in the cloud later)"]
        FE["FE: the review pane, in the browser"]
        Server["Server, in Go<br/>does all the git related commands<br/>and generates the patches"]
        Git["git"]
        Repo[("Your repo")]
    end

    FE <-->|"streams data back and forth"| Server
    Server -->|"runs commands"| Git
    Git -->|"streams output"| Server
    Git <--> Repo
```
