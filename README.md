# 넵넵 nep!nep!

![넵넵 표지](docs/readme/01-cover.png)

> **넵! 제가 정리할게요!**
> "지금 어디까지 왔지?" 회의 중에 바로 답하는 AI 회의 어시스턴트

넵넵은 오프라인 회의를 돕는 AI 회의 어시스턴트입니다. 회의가 끝난 뒤 요약해 주는 데서 멈추지 않고, **회의하는 동안** 정해진 것과 남은 것을 함께 보여 줍니다.

- 서비스: https://dev.nepnep.app
- 팀: kt cloud TECH UP 1팀 **아홉들이** (아홉 + 나들이)

<br>

## 목차

1. [기획 의도](#기획-의도)
2. [주요 기능](#주요-기능)
3. [전체 아키텍처](#전체-아키텍처)
4. [AWS 구성](#aws-구성)
5. [배포 흐름](#배포-흐름)
6. [이 레포(프론트엔드)](#이-레포프론트엔드)
7. [팀 소개](#팀-소개)

<br>

## 기획 의도

### 끝난 뒤 정리는 쉬운데, 회의 중엔 왜 어려울까요?

![문제 제기](docs/readme/02-background.png)

무엇이 결정됐는지는 회의가 끝난 뒤에도 남지만, 회의 중에 오간 말은 나오는 순간부터 흐려지기 시작합니다.

> "저희 놓친 거 없겠죠...?" · "다시 한 번만 말씀해 주세요" · "한참 얘기했는데, 왜 결론이 안 나지" · "이거 왜 이렇게 하기로 했더라"

넵넵은 이렇게 흐려지는 것들을 선명하게 남겨, 더 효율적인 회의를 만들고자 했습니다.

### 사용자 조사

팀 단위로 회의하는 **29명**에게 설문했습니다.

![사용자 조사](docs/readme/03-user-research.png)

| 질문 | 결과 |
|---|---|
| 회의가 원래 목적에 맞게 원활하게 진행된다 | 62% 그렇다 |
| 회의가 길어지면서 처음 주제에서 벗어난 경험이 있다 | 68% 자주 있다 |
| 놓친 내용 때문에 추가 회의나 별도 업무를 한 경험이 있다 | 62% 자주 있다 |
| 회의 정리가 특정 사람에게 의존한다 | 55% 그렇다 |
| 이해가 같은지 확인하지 않고 넘어가는 이유 | 흐름을 끊고 싶지 않아서 27.6%, 나만 모르는 것 같아서 27.6% |

**회의가 원활하다고 느끼면서도, 놓치는 것은 많았습니다.**

수만 명을 대상으로 한 조사에서도 같은 불편이 나타났습니다.

![데스크 리서치](docs/readme/04-desk-research.png)

| 조사 | 결과 |
|---|---|
| Microsoft · 31,000명 | 회의가 끝나면 다음 할 일이 분명하지 않다 55% |
| Microsoft · 31,000명 | 회의에서 있었던 일을 요약하기 어렵다 56% |
| Atlassian · 지식 노동자 5,000명 | 회의가 '후속 회의를 잡자'로 끝나는 일이 잦다 77% |

### 문제와 해결 방향

회의의 손실은 회의 중에 생기지만, 그 자리에서 알아차리고 정리하기는 어렵습니다. 그래서 회의가 끝난 뒤가 아니라 **회의하는 동안** 해결하도록 연결했습니다.

![Pain Point와 Solution](docs/readme/05-pain-point.png)

| Pain point | Solution |
|---|---|
| "논의 흐름을 놓쳐요" | 지금 정해진 것과 남은 것을 함께 보는 기준 제공 |
| "확인하려면 흐름을 끊어야 해요" | 흐름을 끊지 않고 바로 확인하는 창구 제공 |
| "정리가 한 사람에게 몰려요" | 회의 중에 함께 쌓이는 정리 구조 제공 |

> **Service goal**
> 회의하는 동안 모두가 같은 맥락에서, 놓치는 것 없이 회의를 마치도록 돕는 AI 회의 어시스턴트

### 포지셔닝

실시간 전사와 회의 후 요약을 제공하는 서비스는 많지만(Zoom AI Companion, Otter, Granola, 클로바노트, Slack 허들 AI 노트), 넵넵은 **회의하는 동안 안건별 결정·미결 상태**를 보여 주는 데 집중합니다.

![포지셔닝 맵](docs/readme/06-positioning.png)

<br>

## 주요 기능

### 1. 실시간 흐름 캐치
정해진 것과 남은 것을, 회의하는 동안 바로 보여 줍니다.

![실시간 흐름 캐치](docs/readme/07-feature-flow.png)

- **결정 현황**: 안건마다 결정 · 논의 중 · 미결 상태를 한눈에 보여 줍니다.
- **의견 정리**: 주요 의견과 합의되지 않은 의견을 안건별로 실시간 정리합니다.
- **새로운 안건 발견**: 대화에서 새 주제가 보이면 AI가 안건 등록을 제안합니다.

### 2. 넵넵 AI
궁금한 건 흐름을 끊지 않고, 나에게만 보이게 바로 물어봅니다.

![넵넵 AI](docs/readme/08-feature-ai.png)

- **어려운 용어 설명**: 모르는 용어를 회의 맥락에 맞게 풀어서 알려 줍니다.
- **지난 회의록 · 자료 검색**: 지난 회의에서 정한 내용이나 사전 자료를 회의를 멈추지 않고 찾아 줍니다.
- **지금 흐름 질문**: 잠깐 놓친 사이 어디까지 왔는지 요약해 줍니다.

### 3. 커스텀 회의록
우리 팀 양식대로 쓰고, 확정하면 공유와 정리까지 끝납니다.

![커스텀 회의록](docs/readme/09-feature-minutes.png)

1. 팀 양식대로 채운 초안을 확인하고 확정합니다.
2. 확정되는 순간 참석자 모두에게 공유됩니다.
3. 프로젝트 폴더에 남은 안건과 결정 현황이 채워집니다.
4. 배정받은 할 일을 홈에서 바로 확인합니다.

<br>

## 전체 아키텍처

오프라인 회의는 다시 할 수 없습니다. 그래서 **회의가 끊기지 않고, 회의 내용이 새지 않고, 문제가 생겨도 빨리 찾아 되돌릴 수 있도록** 설계했습니다.

![전체 구조](docs/readme/10-architecture.png)

```mermaid
flowchart LR
    U["사용자 브라우저"]

    subgraph Edge["진입"]
        CF["CloudFront"]
        S3W["S3<br/>화면 정적 파일"]
        ALB["ALB"]
    end

    subgraph App["application"]
        USER["user"]
        WS["workspace"]
        MEET["meeting"]
        MIN["minutes"]
        NOTI["notification"]
        ADMIN["admin"]
        REDIS[("Redis<br/>Pub/Sub · TTL · 캐시")]
    end

    subgraph AI["ai"]
        STT["STT<br/>실시간 전사"]
        AIS["AI<br/>정리 · RAG"]
    end

    subgraph Data["데이터 · 메시지"]
        RDS[("RDS PostgreSQL<br/>서비스별 DB")]
        SNS["SNS"]
        SQS["SQS FIFO<br/>서비스별 큐"]
    end

    U -->|화면| CF --> S3W
    CF -->|"API · WebSocket"| ALB
    ALB --> USER & WS & MEET & MIN & NOTI & ADMIN
    ALB -->|"음성 WebSocket"| STT
    MEET <--> AIS
    STT --> MEET
    App --> RDS
    App -->|이벤트 발행| SNS --> SQS -->|서비스별 구독| App
```

| 구성 | 쓰는 이유 |
|---|---|
| MSA (서비스 5개 + AI·STT) | 한 서비스의 장애가 회의 전체로 번지지 않도록 나눴습니다. DB도 서비스마다 따로 둡니다. |
| Redis | 여러 파드에 흩어진 WebSocket에 Pub/Sub로 같은 소식을 보내고, 만료가 필요한 토큰·인증 코드는 TTL로 관리합니다. |
| SNS + SQS | "회의가 끝났다" 같은 소식을 한 번 보내면 여러 서비스에 나눠 주고, 받는 서비스가 잠시 멈춰도 사라지지 않게 보관합니다. Kafka는 작은 서비스에 비해 운영 부담이 커서 바꿨습니다. |
| Outbox · Inbox · DLQ | 메시지가 빠지거나 두 번 처리되지 않게 하고, 계속 실패한 메시지는 따로 모아 확인합니다. |

<br>

## AWS 구성

![인프라 설계: 운영 수준 멀티 AZ와 DEV 구성](docs/readme/11-infra-multi-az.png)

![EKS 네임스페이스 구성](docs/readme/13-eks.png)

```mermaid
flowchart TB
    U["사용자"] --> R53["Route 53<br/>nepnep.app"]
    R53 --> CF["CloudFront<br/>ACM 인증서 · HTTPS"]

    CF -->|"기본 경로<br/>OAC"| S3F["S3<br/>프론트 정적 파일 (비공개)"]
    CF -->|"/api · /ws<br/>캐시 안 함"| ALB["ALB<br/>ALB Controller가 Ingress로 관리"]

    subgraph VPC["VPC"]
        ALB
        subgraph EKS["EKS 클러스터 1개 · 네임스페이스로 역할 분리"]
            NS1["application<br/>서비스 5개 · admin · Redis"]
            NS2["ai<br/>AI · STT (KEDA 확장)"]
            NS3["observability<br/>Alloy · Loki · Tempo · Prometheus · Grafana"]
            NS4["argocd · external-secrets<br/>배포 · 비밀값"]
        end
        RDS[("RDS PostgreSQL 16")]
    end

    ALB --> NS1 & NS2
    NS1 & NS2 --> RDS
    NS1 <--> MQ["SNS · SQS FIFO · DLQ"]
    NS1 --> SES["SES<br/>메일 발송"]
    NS4 --> SM["Secrets Manager"]
    NS3 --> S3O["S3<br/>로그 · 트레이스 보관"]
    ECR["ECR<br/>검사를 통과한 이미지"] --> EKS
```

| 영역 | 구성 | 쓰는 이유 |
|---|---|---|
| 진입 | CloudFront + S3 (OAC) | 화면 파일은 서버 없이 S3에 두고, 가까운 곳에서 빠르게 전달합니다. S3는 CloudFront로만 열어 둡니다. |
| 진입 | CloudFront → ALB | 화면과 API가 같은 주소를 써서, API·WebSocket만 캐시 없이 ALB로 넘깁니다. |
| 실행 | EKS + 네임스페이스 | 작은 팀이 서비스 일곱 개를 운영하므로, 클러스터는 하나만 두고 역할별로 나눴습니다. |
| 실행 | Deployment · Probe · 파드 2개 | 회의 도중 파드가 죽어도 쿠버네티스가 다시 띄우고, 준비되지 않은 파드로는 요청을 보내지 않습니다. |
| 고가용성 | 운영 설계는 멀티 AZ | 한 데이터센터에 문제가 생겨도 다른 쪽이 이어받습니다. DEV는 비용 때문에 단일 AZ로 줄이고 평일 9~18시에만 켭니다. |
| 보안 | GitHub OIDC · Pod Identity | 오래 쓰는 AWS 키를 어디에도 두지 않고, 그때그때 임시 자격 증명을 받습니다. |
| 보안 | Secrets Manager + ESO | 비밀값은 한 곳에만 두고, git이나 설정 파일에 적지 않습니다. |
| 보안 | non-root · 읽기 전용 파일 시스템 | 컨테이너가 뚫려도 할 수 있는 일을 줄입니다. |
| 관측 | 메트릭 · 로그 · 트레이스 | 회의 중 문제는 다시 재현할 수 없어서, 지나간 뒤에도 원인을 찾을 수 있게 Grafana 한 곳에 모읍니다. |

![모니터링 구성](docs/readme/14-observability.png)

<br>

## 배포 흐름

회의는 업무 시간 내내 열려 있어서, 배포 실수는 진행 중인 회의에 바로 영향을 줍니다. 그래서 **검사한 이미지만, 기록한 버전으로** 배포합니다.

![배포 흐름](docs/readme/15-deploy-flow.png)

```mermaid
flowchart LR
    subgraph CI["GitHub Actions"]
        B["빌드 · 테스트"] --> T["Trivy 검사<br/>HIGH·CRITICAL이면 중단"] --> E["ECR 게시<br/>digest 기록"]
    end
    E --> REL["정식 릴리스 v1.0.N<br/>다시 빌드하지 않음"]
    REL --> PR["infra 레포<br/>digest 변경 PR"]
    PR --> ARGO["Argo CD<br/>Git과 클러스터를 맞춤"]
    ARGO --> POD["파드 digest 확인"]
```

- **digest로 배포**: 태그는 덮어쓸 수 있어서, 이미지 내용으로 만든 digest를 배포 설정에 적습니다. 문제가 생기면 직전 digest로 되돌립니다.
- **GitOps**: 서버에 직접 배포하지 않고 Git에 기록하면 Argo CD가 맞춰 줍니다. 무엇이 떠 있는지 Git에 남습니다.
- **Trivy**: 기반 이미지에 남은 취약점(예: xz 백도어)을 게시 전에 막습니다.

![검사한 이미지를 그대로 배포](docs/readme/16-digest.png)

프론트엔드는 이미지 대신 정적 파일을 배포합니다. 자세한 내용은 [DEV-DEPLOY.md](DEV-DEPLOY.md)에 있습니다.

```mermaid
flowchart LR
    D["dev 병합"] --> BUILD["npm ci · build"] --> OIDC["OIDC로<br/>임시 권한"] --> UP["S3 업로드<br/>assets 먼저, index.html 마지막"] --> INV["CloudFront<br/>캐시 갱신 · 결과 비교"]
```

<br>

## 이 레포(프론트엔드)

### 기술 스택
- React 19 · TypeScript · Vite
- React Router
- CSS Modules
- Oxlint

### 폴더 구조

```
src/
├── api/          # 서비스별 API 호출
├── auth/         # 로그인 상태, 토큰 보관
├── components/   # 공통 UI 컴포넌트
├── meeting/      # 회의 중 실시간 전사(STT) WebSocket
├── pages/        # 화면 (home, meeting, minutes, folder, workspace, settings ...)
├── tutorial/     # 온보딩 튜토리얼
├── hooks/ · utils/ · types/ · constants/
└── main.tsx
```

### 로컬 실행

```bash
npm ci
npm run dev      # 개발 서버
npm run build    # 타입 검사 + 빌드
npm run lint
```

개발 서버에서는 Vite가 `/api`, `/ws` 요청을 백엔드로 넘깁니다.

<br>

## 팀 소개

![팀 소개](docs/readme/17-team.png)

| 파트 | 이름 | 역할 |
|---|---|---|
| 기획 · 디자인 (Product Design) | 김민솔 | UX Lead |
| | 조윤영 | UI Lead |
| AI (Generative AI) | 김진형 | AI Lead |
| | 이태화 | AI Engineer |
| 클라우드 네이티브 (Cloud Native) | 변중연 | Tech Lead |
| | 최인서 | DevOps Lead |
| | 강형구 | Cloud Infra |
| | 오수아 | Observability |
| | 김진홍 | Platform |

> 지금까지 아홉 명이서 떠난 나들이가, 넵넵이라는 하나의 서비스로 도착했습니다.
