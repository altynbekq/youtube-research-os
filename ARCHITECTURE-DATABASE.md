# Database Layer — completed extension

```mermaid
flowchart TD
  CE[Collector Engine] --> RIE[Research Intelligence Engine]
  RIE --> RR[ResearchReport V2]
  RR --> PE[PersistenceEngine]
  PE --> TX[SQLite transaction]
  TX --> CR[ChannelRepository]
  TX --> VR[VideoRepository]
  TX --> SR[ResearchSessionRepository]
  TX --> AR[Analysis repositories]
  AR --> ST[StatisticsRepository]
  AR --> PA[PatternRepository]
  AR --> SG[StrategyRepository]
  AR --> OU[OutlierRepository]
  AR --> OP[OpportunityRepository]
  AR --> GE[GenomeRepository]
  AR --> RE[ReportRepository]
  RHS[ResearchHistoryService] --> SR
  RHS --> AR
  RHS --> DE[DiffEngine]
  DE --> RD[ResearchDiff]
```

All three services receive dependencies through their constructors. Existing analysis engines are unchanged.
