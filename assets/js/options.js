/*
 * 遊戲需求單：全部步驟與選項資料
 * 內容以《需求網站-選項架構.md》為準。
 *
 * 欄位 type：
 *   text / email / textarea / number / date  一般輸入
 *   goals    1–3 條學習目標
 *   chips    小按鈕選擇（multi: 是否複選；other: 是否有「其他」可填）
 *   cards    選項卡片（有範例圖、說明、啤酒數）
 *   gameplay 玩法卡片（主要玩法 1 個＋備選 1 個）
 *   files    檔案上傳
 * designer: true  → 畫面上會多一個「交給設計師決定」（值為 "designer"，算 0 瓶）
 * mode: "full" / "lite" → 只在內容步驟的完整版／精簡版顯示
 * 畫風的 dims：["2d"]、["3d"] 或兩者，依步驟 7 過濾
 * 範例圖：assets/img/options/<選項 id>.webp
 */
(function () {
  "use strict";

  var DESIGNER = {
    id: "designer",
    name: "交給設計師決定",
    emoji: "🤝",
    beers: 0,
    desc: "看不太懂、或還拿不定主意也沒關係，設計師會依你其他的選擇幫你挑最合適的。",
    game: "",
    classroom: "",
    fit: "還不確定、想先聽聽專業建議的時候",
    unfit: "你心裡已經有明確想法的時候（直接選會更準確）"
  };

  var steps = [
    {
      id: "welcome",
      title: "歡迎",
      navTitle: "歡迎",
      fields: []
    },

    /* ---------- 步驟 1 ---------- */
    {
      id: "basic",
      title: "基本資料",
      navTitle: "基本資料",
      intro: "讓設計師知道怎麼稱呼你、怎麼聯絡你。這些資料只會出現在需求表上，不會公開。",
      aiExamples: ["希望完成日期要抓多久比較合理？", "Email 和 LINE 一定要兩個都填嗎？"],
      fields: [
        { id: "name", type: "text", label: "怎麼稱呼你", placeholder: "例如：王老師", required: true, autocomplete: "name" },
        { id: "school", type: "text", label: "學校或單位", placeholder: "例如：○○國小", required: true, autocomplete: "organization" },
        { id: "email", type: "email", label: "Email", placeholder: "例如：teacher@example.com", hint: "需求表 PDF 會寄到這個信箱。Email 和 LINE 至少填一個。", autocomplete: "email" },
        { id: "line", type: "text", label: "LINE ID", placeholder: "選填" },
        { id: "dueDate", type: "date", label: "希望完成日期", required: true, flexibleLabel: "沒有特定日期，跟設計師討論", hint: "一般小型遊戲大約需要 2–6 週，越費工的需要越久。" }
      ]
    },

    /* ---------- 步驟 2 ---------- */
    {
      id: "purpose",
      title: "遊戲目的",
      navTitle: "遊戲目的",
      intro: "這個遊戲主要想用來做什麼？可以複選。選「教新內容」或「複習或小考」，下一步會請你填教材資訊；其他目的只會問主題。",
      aiExamples: ["教新內容和複習用的遊戲有什麼不一樣？", "畢業禮物適合做成什麼樣的遊戲？", "同時勾很多目的會不會比較貴？"],
      fields: [
        {
          id: "purposes", type: "cards", multi: true, required: true, designer: true,
          label: "遊戲目的（可複選）",
          options: [
            { id: "teach-new", name: "教新內容", emoji: "📖", beers: 0,
              desc: "用遊戲帶學生認識新單元。",
              game: "邊玩邊學的教學 App",
              classroom: "新單元的引起動機、概念介紹",
              fit: "想讓學生第一次接觸就有興趣的單元",
              unfit: "需要老師大量講解、遊戲很難說清楚的抽象概念" },
            { id: "review-quiz", name: "複習或小考", emoji: "📝", beers: 0,
              desc: "單元結束前的複習、隨堂測驗。",
              game: "益智問答、單字練習遊戲",
              classroom: "單元複習、考前練習、隨堂小考",
              fit: "已經教過、需要反覆練習的內容",
              unfit: "需要正式計分、不能出錯的段考" },
            { id: "class-management", name: "班級經營、獎勵", emoji: "🌟", beers: 0,
              desc: "表現好可以玩、累積班級點數。",
              game: "集點、養成類小遊戲",
              classroom: "完成任務換遊戲時間、全班集點",
              fit: "想建立班級氣氛與獎勵制度",
              unfit: "需要嚴格評量學習成果的時候" },
            { id: "event", name: "活動用", emoji: "🎪", beers: 0,
              desc: "校慶、園遊會攤位、招生宣傳、營隊。",
              game: "闖關攤位、派對小遊戲",
              classroom: "校慶闖關、營隊破冰、招生展示",
              fit: "一次性活動、很多人輪流玩",
              unfit: "需要長期使用、反覆練習的教學" },
            { id: "just-for-fun", name: "純粹好玩", emoji: "🎈", beers: 0,
              desc: "下課、畢業紀念、送給學生的禮物。",
              game: "休閒小遊戲、紀念遊戲",
              classroom: "畢業紀念、節日禮物、下課放鬆",
              fit: "想給學生驚喜或留下回憶",
              unfit: "需要對應課綱、評量學習的用途" }
          ]
        }
      ]
    },

    /* ---------- 步驟 3 ---------- */
    {
      id: "content",
      title: "內容",
      navTitle: "內容",
      intro: "告訴設計師遊戲裡要放什麼內容。看不懂的欄位可以先跳過（選填的不用填），或問右下角的 AI。",
      introLite: "告訴設計師遊戲的主題和想放進去的東西，可以上傳照片或參考圖。",
      aiExamples: ["學習目標要怎麼寫比較好？", "核心素養一定要勾嗎？", "題目來源選哪一個比較省事？"],
      fields: [
        /* 完整版（教學用） */
        { id: "stages", mode: "full", type: "chips", multi: true, required: true, designer: true,
          label: "學習階段（可複選）",
          options: [
            { id: "stage-1", name: "第一學習階段（國小 1–2 年級）" },
            { id: "stage-2", name: "第二學習階段（國小 3–4 年級）" },
            { id: "stage-3", name: "第三學習階段（國小 5–6 年級）" },
            { id: "stage-4", name: "第四學習階段（國中）" },
            { id: "stage-5", name: "第五學習階段（高中）" }
          ] },
        { id: "subject", mode: "full", type: "chips", multi: false, other: true, required: true, designer: true,
          label: "領域／科目",
          options: [
            { id: "chinese", name: "國語文" }, { id: "english", name: "英語文" }, { id: "math", name: "數學" },
            { id: "science", name: "自然" }, { id: "social", name: "社會" }, { id: "arts", name: "藝術" },
            { id: "integrative", name: "綜合" }, { id: "technology", name: "科技" }, { id: "health-pe", name: "健體" },
            { id: "local-language", name: "本土語" }, { id: "other", name: "其他" }
          ] },
        { id: "unit", mode: "full", type: "text", label: "版本與單元", placeholder: "例如：翰林五上 第3單元 分數", hint: "知道的話填一下，設計師比較好對照課本。" },
        { id: "goals", mode: "full", type: "goals", required: true, max: 3,
          label: "學習目標（1–3 條）", prefix: "學生玩完之後，要能夠",
          placeholder: "例如：比較兩個分數的大小",
          hint: "寫「做得到的事」會更清楚，例如「說出」「算出」「分辨」。" },
        { id: "competencies", mode: "full", type: "chips", multi: true,
          label: "核心素養（選填）", hint: "不確定可以不勾。",
          options: [
            { id: "A1", name: "A1 身心素質與自我精進" }, { id: "A2", name: "A2 系統思考與解決問題" },
            { id: "A3", name: "A3 規劃執行與創新應變" }, { id: "B1", name: "B1 符號運用與溝通表達" },
            { id: "B2", name: "B2 科技資訊與媒體素養" }, { id: "B3", name: "B3 藝術涵養與美感素養" },
            { id: "C1", name: "C1 道德實踐與公民意識" }, { id: "C2", name: "C2 人際關係與團隊合作" },
            { id: "C3", name: "C3 多元文化與國際理解" }
          ] },
        { id: "issues", mode: "full", type: "chips", multi: true,
          label: "議題融入（選填）", hint: "108 課綱的 19 項議題，有想融入的再勾。",
          options: [
            { id: "gender", name: "性別平等" }, { id: "human-rights", name: "人權" }, { id: "environment", name: "環境" },
            { id: "ocean", name: "海洋" }, { id: "morality", name: "品德" }, { id: "life", name: "生命" },
            { id: "law", name: "法治" }, { id: "tech", name: "科技" }, { id: "information", name: "資訊" },
            { id: "energy", name: "能源" }, { id: "safety", name: "安全" }, { id: "disaster", name: "防災" },
            { id: "family", name: "家庭教育" }, { id: "career", name: "生涯規劃" }, { id: "multicultural", name: "多元文化" },
            { id: "reading", name: "閱讀素養" }, { id: "outdoor", name: "戶外教育" }, { id: "international", name: "國際教育" },
            { id: "indigenous", name: "原住民族教育" }
          ] },
        { id: "source", mode: "full", type: "chips", multi: false, required: true, designer: true,
          label: "題目來源",
          options: [
            { id: "teacher-provides", name: "我提供題目" },
            { id: "from-textbook", name: "照課本內容" },
            { id: "designer-writes", name: "請設計師出題" },
            { id: "ai-writes", name: "AI 出題、老師審核" }
          ] },
        { id: "qtypes", mode: "full", type: "chips", multi: true,
          label: "題型（選填）",
          options: [
            { id: "multiple-choice", name: "選擇" }, { id: "true-false", name: "是非" }, { id: "matching", name: "配對" },
            { id: "fill-blank", name: "填空" }, { id: "ordering", name: "排序" }
          ] },
        { id: "qcount", mode: "full", type: "number", label: "大約幾題（選填）", placeholder: "例如：20", min: 1 },
        { id: "materials", mode: "full", type: "files",
          label: "上傳教材（選填）", hint: "PDF、Word、圖片、PPT 都可以；單檔 10 MB 以內，最多 10 個檔案。" },

        /* 精簡版（活動、獎勵、純娛樂） */
        { id: "theme", mode: "lite", type: "text", required: true,
          label: "主題", placeholder: "例如：畢業紀念、全班同學當角色／校慶闖關" },
        { id: "age", mode: "lite", type: "chips", multi: false, required: true, designer: true,
          label: "玩家年齡",
          options: [
            { id: "lower-elementary", name: "國小低年級" }, { id: "middle-elementary", name: "國小中年級" },
            { id: "upper-elementary", name: "國小高年級" }, { id: "junior-high", name: "國中" },
            { id: "senior-high", name: "高中" }, { id: "adult", name: "大人" }, { id: "any-age", name: "不限" }
          ] },
        { id: "stuff", mode: "lite", type: "textarea",
          label: "想放進去的內容（選填）", placeholder: "例如：全班同學的照片、校園地點、班級回憶、老師的口頭禪…" },
        { id: "assets", mode: "lite", type: "files",
          label: "上傳素材（選填）", hint: "照片、Logo、參考圖；單檔 10 MB 以內，最多 10 個檔案。" }
      ]
    },

    /* ---------- 步驟 4 ---------- */
    {
      id: "context",
      title: "使用情境與連線",
      navTitle: "使用情境",
      intro: "學生會在哪裡、用什麼裝置、怎麼玩？這會影響遊戲的設計和費工程度。",
      aiExamples: ["學校網路不太穩，要選哪一種連線？", "成績上傳和即時連線差在哪裡？", "全班 30 人同時玩需要注意什麼？"],
      fields: [
        { id: "where", type: "chips", multi: true, required: true, designer: true, label: "在哪裡玩（可複選）",
          options: [
            { id: "projector", name: "全班看投影一起玩" }, { id: "own-device", name: "各自用平板或電腦" },
            { id: "at-home", name: "回家玩" }, { id: "campus-walk", name: "校園走動" }, { id: "booth", name: "活動攤位" }
          ] },
        { id: "how", type: "chips", multi: true, required: true, designer: true, label: "怎麼玩（可複選）",
          options: [
            { id: "solo", name: "一個人玩" }, { id: "team-coop", name: "分組合作" },
            { id: "team-versus", name: "分組對戰" }, { id: "whole-class", name: "全班一起" }
          ] },
        { id: "duration", type: "chips", multi: false, required: true, designer: true, label: "每次玩多久",
          options: [
            { id: "under-5", name: "5 分鐘內" }, { id: "10-15", name: "10–15 分鐘" },
            { id: "one-period", name: "一節課" }, { id: "multi-period", name: "跨好幾堂課" }
          ] },
        { id: "players", type: "number", label: "玩家人數（大約）", placeholder: "例如：28", min: 1, hint: "不確定可以先填大概的數字，或留空。" },
        { id: "devices", type: "chips", multi: true, required: true, label: "裝置（可複選）",
          options: [
            { id: "ipad", name: "iPad" }, { id: "chromebook", name: "Chromebook" }, { id: "android-tablet", name: "Android 平板" },
            { id: "computer-lab", name: "電腦教室" }, { id: "phone", name: "手機" }, { id: "not-sure", name: "不確定" }
          ] },
        { id: "network", type: "chips", multi: false, required: true, label: "網路狀況",
          options: [
            { id: "stable", name: "穩定" }, { id: "unstable", name: "不一定，最好能離線" }
          ] },
        {
          id: "connection", type: "cards", multi: false, required: true, designer: true,
          designerDesc: "依玩法建議。",
          label: "要不要連線？",
          notes: [
            "「成績上傳」和「即時連線」需要另外接免費的雲端服務（例如 Firebase 免費方案），有人數和用量上限。",
            "即時連線最怕學校網路不穩，斷線時遊戲可能中斷。"
          ],
          options: [
            { id: "no-network", name: "不需要連線", emoji: "📴", beers: 0,
              desc: "每台裝置各玩各的，最穩定，沒網路也能玩。",
              game: "單機版小遊戲", classroom: "學生各自練習",
              fit: "網路不穩、各自練習", unfit: "需要老師在後台看到每個人成績" },
            { id: "shared-screen", name: "同一個畫面一起玩", emoji: "📺", beers: 0,
              desc: "投影或一台平板，大家輪流或一起看。",
              game: "派對遊戲輪流玩", classroom: "全班看投影搶答",
              fit: "只有一台電腦＋投影機的教室", unfit: "每個學生要各自練習、各自計分" },
            { id: "cloud-scores", name: "成績上傳到雲端", emoji: "☁️", beers: 2,
              desc: "玩完把分數送到老師那裡，可以看全班排行，但不是即時同步。",
              game: "手機遊戲的每週排行榜", classroom: "回家作業交成績、全班排行",
              fit: "回家作業、想收集全班成績", unfit: "完全沒有網路的環境" },
            { id: "realtime-multiplayer", name: "即時多人連線", emoji: "⚡", beers: 4,
              desc: "大家同時在線上，彼此的動作馬上看得到，可以即時對戰或合作。",
              game: "線上對戰遊戲", classroom: "全班同時搶答、分組即時對戰",
              fit: "網路穩定、想要熱鬧的即時對戰", unfit: "學校網路不穩（斷線時遊戲可能中斷）" }
          ]
        }
      ]
    },

    /* ---------- 步驟 5 ---------- */
    {
      id: "gameplay",
      title: "遊戲玩法",
      navTitle: "遊戲玩法",
      intro: "從下面 20 種玩法挑 1 個「主要玩法」，想的話可以再挑 1 個「備選」。啤酒數只算主要玩法。",
      aiExamples: ["塔防適合教數學嗎？", "哪一種玩法最適合單元複習？", "國小低年級玩哪種比較不會太難？"],
      fields: [
        {
          id: "gameplay", type: "gameplay", required: true, designer: true,
          label: "主要玩法（1 個）＋備選（選填 1 個）",
          options: [
            { id: "quiz", name: "問答搶答", emoji: "❓", beers: 2,
              desc: "回答題目搶分數、看排名。", game: "瘋狂問答、益智問答節目", classroom: "單元複習搶答，像 Kahoot",
              fit: "單元複習、全班熱身", unfit: "需要深入思考、沒有標準答案的內容" },
            { id: "story-choice", name: "劇情選擇", emoji: "📚", beers: 2,
              desc: "讀故事、做選擇，不同選擇有不同結局。", game: "奇異人生、互動電影", classroom: "扮演歷史人物做抉擇",
              fit: "品德、歷史、生活情境的思考討論", unfit: "閱讀能力還不夠的低年級" },
            { id: "match-sort", name: "配對分類", emoji: "🧩", beers: 2,
              desc: "把卡片拖到正確的地方。", game: "整理收納類遊戲", classroom: "把動物拖到正確的棲地",
              fit: "分類、對應關係的概念", unfit: "需要計算過程的題目" },
            { id: "hidden-object", name: "尋物找不同", emoji: "🔍", beers: 2,
              desc: "在畫面中找出指定的東西。", game: "隱藏物品遊戲、找找看繪本", classroom: "在古畫裡找出指定的器物",
              fit: "觀察力、認識圖像細節", unfit: "螢幕很小的手機、內容以文字為主" },
            { id: "escape-room", name: "密室逃脫", emoji: "🔐", beers: 3,
              desc: "解出謎題拿到線索，一關一關開鎖。", game: "實境密室逃脫、The Room", classroom: "解數學題得到密碼開鎖",
              fit: "分組合作解題、綜合應用", unfit: "只有 5 分鐘的零碎時間" },
            { id: "physics-puzzle", name: "物理解謎", emoji: "🎯", beers: 3,
              desc: "調整角度、力道，讓東西照物理規則動。", game: "憤怒鳥、割繩子", classroom: "調整角度認識拋物線",
              fit: "自然科學、力與運動的概念", unfit: "跟物理動作無關的文字內容" },
            { id: "platformer", name: "平台跳躍", emoji: "🍄", beers: 3,
              desc: "控制角色跑跳、閃避障礙。", game: "超級瑪利歐", classroom: "跳到正確答案的平台上",
              fit: "喜歡動作遊戲的學生、簡單選擇題", unfit: "操作不熟練的低年級或平板觸控" },
            { id: "endless-runner", name: "無盡跑酷", emoji: "🏃", beers: 3,
              desc: "角色一直往前跑，左右閃避。", game: "地鐵跑酷", classroom: "跑進正確答案的跑道",
              fit: "快速反應的單字、九九乘法練習", unfit: "需要慢慢想的題目" },
            { id: "rhythm", name: "節奏音樂", emoji: "🥁", beers: 3,
              desc: "跟著音樂節拍按按鈕。", game: "太鼓達人", classroom: "跟著節奏唸英文單字",
              fit: "語文朗讀、音樂課", unfit: "教室不方便放聲音的情境" },
            { id: "card-battle", name: "卡牌對戰", emoji: "🃏", beers: 3,
              desc: "用卡片組合出招。", game: "寶可夢卡牌、爐石戰記", classroom: "用元素卡組合化合物出招",
              fit: "需要組合、搭配的知識", unfit: "規則要很簡單、馬上能玩的場合" },
            { id: "pet-raising", name: "養成打卡", emoji: "🐣", beers: 3,
              desc: "每天回來玩，角色或寵物會長大。", game: "電子雞、多鄰國連勝", classroom: "每天練九九乘法，寵物就長大",
              fit: "需要每天練習的內容", unfit: "只玩一次的活動" },
            { id: "cozy-sim", name: "療癒經營", emoji: "🌱", beers: 3,
              desc: "沒有失敗壓力，慢慢種田或布置。", game: "動物森友會、星露谷物語", classroom: "照顧生態池、認識物種",
              fit: "自然生態、讓學生放鬆探索", unfit: "需要在短時間內評量的情境" },
            { id: "adventure-rpg", name: "闖關冒險", emoji: "⚔️", beers: 4,
              desc: "打怪、升級、一路往前走。", game: "勇者鬥惡龍、寶可夢", classroom: "答對題目才能打倒怪物",
              fit: "大量題目、想讓學生一直玩下去", unfit: "只有一節課、時間很短" },
            { id: "management-sim", name: "模擬經營／決策", emoji: "🏪", beers: 4,
              desc: "扮演角色做決定，看見後果。", game: "模擬城市、開羅遊戲", classroom: "經營小店，學會算收支",
              fit: "數學應用、社會、理財", unfit: "低年級（規則對他們可能太複雜）" },
            { id: "tower-defense", name: "塔防", emoji: "🏰", beers: 4,
              desc: "蓋防禦塔擋住一波波來襲的敵人。", game: "植物大戰殭屍", classroom: "答對才能蓋砲塔",
              fit: "反覆練習、需要策略思考", unfit: "完全沒玩過遊戲、需要很簡單操作的學生" },
            { id: "location-quest", name: "實境任務", emoji: "🗺️", beers: 4,
              desc: "走到真實地點解任務。", game: "Pokémon GO", classroom: "校園植物尋寶",
              fit: "校園導覽、戶外教育、營隊", unfit: "只能待在教室、沒有行動裝置" },
            { id: "party-minigames", name: "派對小遊戲合輯", emoji: "🎉", beers: 4,
              desc: "很多短小遊戲輪流玩。", game: "瑪利歐派對", classroom: "分組輪流挑戰各科小遊戲",
              fit: "活動、班級同樂、跨科複習", unfit: "只需要一種練習方式的單元" },
            { id: "roguelike", name: "每局不同的挑戰", emoji: "🎲", beers: 5,
              desc: "每局關卡隨機，失敗了變強再挑戰。", game: "殺戮尖塔、哈迪斯", classroom: "每局隨機出題，反覆練單字",
              fit: "大題庫、想讓學生重玩很多次", unfit: "題目很少、時間很緊的專案" },
            { id: "sandbox", name: "沙盒建造", emoji: "🧱", beers: 5,
              desc: "自由蓋東西、自己定目標。", game: "Minecraft", classroom: "蓋出古代建築或社區",
              fit: "創作、專題、自由探索", unfit: "需要明確答案與計分的評量" },
            { id: "ai-character-chat", name: "AI 角色對話", emoji: "🤖", beers: 5,
              desc: "打字和 AI 扮演的角色聊天。", game: "AI 聊天角色遊戲", classroom: "訪問 AI 扮演的李白",
              fit: "語文表達、歷史人物訪談", unfit: "沒有預算、不會打字的學生",
              note: "需要另外的費用與後端：AI 是付費服務，金鑰也不能安全地放在網頁上，要另外架設伺服器。" }
          ]
        }
      ]
    },

    /* ---------- 步驟 6 ---------- */
    {
      id: "interaction",
      title: "互動方式",
      navTitle: "互動方式",
      intro: "學生要用什麼動作來玩？可以複選。啤酒數取你勾選中最高的那一項。",
      aiExamples: ["低年級適合用哪種操作？", "語音互動在吵雜的教室可以用嗎？"],
      fields: [
        {
          id: "items", type: "cards", multi: true, required: true, designer: true,
          label: "互動方式（可複選）",
          options: [
            { id: "tap", name: "點選", emoji: "👆", beers: 1,
              desc: "點按鈕或選項，最容易上手。", game: "大部分手機小遊戲", classroom: "點選正確答案",
              fit: "所有年齡，特別是低年級", unfit: "想訓練拼寫、書寫的內容" },
            { id: "drag", name: "拖曳", emoji: "✋", beers: 2,
              desc: "把東西拖到目標位置。", game: "整理收納、拼圖遊戲", classroom: "把詞語拖到正確的句子裡",
              fit: "分類、配對、排序", unfit: "需要快速反應的玩法" },
            { id: "typing", name: "打字輸入", emoji: "⌨️", beers: 1,
              desc: "自己輸入答案。", game: "文字冒險、填字遊戲", classroom: "拼出英文單字",
              fit: "會打字的中高年級以上", unfit: "國小低年級（還不太會打字）" },
            { id: "draw-trace", name: "畫線／描寫", emoji: "✏️", beers: 3,
              desc: "連連看、描字。", game: "連連看、塗鴉遊戲", classroom: "描寫生字筆順、連出對應關係",
              fit: "生字練習、連連看", unfit: "用滑鼠操作的電腦教室（較難畫）" },
            { id: "voice", name: "說話（語音）", emoji: "🎤", beers: 4,
              desc: "對著麥克風唸。", game: "唱歌、語音指令遊戲", classroom: "唸出英文單字或課文",
              fit: "口說練習、本土語", unfit: "吵雜的教室、全班同時玩" },
            { id: "move-character", name: "移動角色", emoji: "🕹️", beers: 3,
              desc: "用方向鍵或搖桿走動。", game: "超級瑪利歐、寶可夢", classroom: "控制角色走到答案旁",
              fit: "冒險、跳躍類玩法", unfit: "操作還不熟練的低年級" }
          ]
        }
      ]
    },

    /* ---------- 步驟 7 ---------- */
    {
      id: "dimension",
      title: "2D／3D",
      navTitle: "2D／3D",
      intro: "遊戲畫面要平面（2D）還是立體（3D）？下一步的畫風會依這裡的選擇顯示。",
      aiExamples: ["3D 會不會太貴？", "學校的舊平板可以跑 3D 嗎？"],
      fields: [
        {
          id: "value", type: "cards", multi: false, required: true, designer: true,
          designerDesc: "依玩法建議。",
          label: "2D 或 3D（二選一）",
          options: [
            { id: "dim-2d", name: "2D 平面", emoji: "🖼️", beers: 1,
              desc: "像繪本或卡通，載入快、平板順，大部分小型遊戲都是 2D。",
              game: "憤怒鳥、星露谷物語", classroom: "大部分教學遊戲",
              fit: "平板、舊電腦、想要快速完成", unfit: "需要轉動視角、看立體結構的內容" },
            { id: "dim-3d", name: "3D 立體", emoji: "🧊", beers: 3,
              desc: "可以轉動視角、有空間感；費工，舊平板可能卡頓。",
              game: "Minecraft、動物森友會", classroom: "觀察立體幾何、在 3D 校園裡走動",
              fit: "空間概念、需要沉浸感", unfit: "舊平板、預算或時間有限" }
          ]
        }
      ]
    },

    /* ---------- 步驟 8 ---------- */
    {
      id: "style",
      title: "畫風",
      navTitle: "畫風",
      intro: "選一個你喜歡的畫面風格。這裡只顯示跟上一步（2D／3D）相容的畫風。",
      aiExamples: ["國小學生比較喜歡哪種畫風？", "像素風會不會看起來太舊？"],
      fields: [
        {
          id: "value", type: "cards", multi: false, required: true, designer: true,
          label: "畫風（單選）",
          options: [
            { id: "flat-illustration", name: "扁平插畫", emoji: "🎨", beers: 1, dims: ["2d"],
              desc: "乾淨、現代，像教科書插圖。", game: "Alto 的冒險", classroom: "各科都適合的清爽畫面",
              fit: "各年齡、想要清楚好讀", unfit: "想要強烈個性或復古感" },
            { id: "pixel-art", name: "像素風", emoji: "👾", beers: 2, dims: ["2d"],
              desc: "復古電玩、可愛。", game: "星露谷物語", classroom: "冒險、養成類遊戲",
              fit: "中高年級以上、喜歡電玩的學生", unfit: "需要看清楚細節的圖（如古畫、地圖）" },
            { id: "chibi-cartoon", name: "Q 版卡通", emoji: "🐥", beers: 2, dims: ["2d"],
              desc: "活潑、適合國小。", game: "憤怒鳥", classroom: "國小各科遊戲",
              fit: "國小、活潑的主題", unfit: "高中生或比較嚴肅的主題" },
            { id: "watercolor-storybook", name: "手繪水彩／繪本", emoji: "🖌️", beers: 3, dims: ["2d"],
              desc: "溫暖、有故事感。", game: "奧日", classroom: "繪本故事、語文、品德",
              fit: "故事性強的遊戲、畢業紀念", unfit: "動作快、畫面要很清楚的遊戲" },
            { id: "low-poly", name: "低多邊形", emoji: "🔷", beers: 2, dims: ["3d"],
              desc: "積木感、簡潔的 3D。", game: "紀念碑谷", classroom: "3D 校園、立體幾何",
              fit: "想要 3D 又不要太費工", unfit: "需要細緻寫實的畫面" },
            { id: "cartoon-3d", name: "卡通 3D", emoji: "🧸", beers: 4, dims: ["3d"],
              desc: "像動畫電影。", game: "動物森友會", classroom: "沉浸式探索、角色扮演",
              fit: "想要精緻吸睛的 3D", unfit: "舊平板、時間或預算有限" },
            { id: "realistic", name: "寫實", emoji: "📷", beers: 5, dims: ["2d", "3d"],
              desc: "接近真實照片。", game: "模擬飛行類", classroom: "自然觀察、真實場景模擬",
              fit: "需要看起來跟真的一樣的內容", unfit: "國小低年級、預算有限" }
          ]
        }
      ]
    },

    /* ---------- 步驟 9 ---------- */
    {
      id: "extras",
      title: "加值功能",
      navTitle: "加值功能",
      optional: true,
      intro: "這些功能可加可不加（選填），每加一項都會多一些費工程度。都不需要的話，直接按「下一步」。",
      aiExamples: ["成績紀錄會不會有個資問題？", "老師自己改題目是怎麼改？"],
      fields: [
        {
          id: "items", type: "cards", multi: true, required: false, designer: true,
          label: "加值功能（選填，可複選）",
          options: [
            { id: "leaderboard-badges", name: "排行榜＋徽章", emoji: "🏅", beers: 1,
              desc: "顯示排名，達成目標可以拿到徽章。", game: "手機遊戲的成就徽章", classroom: "全班排行、集徽章換獎勵",
              fit: "喜歡競爭、需要動機的班級", unfit: "不想讓學生互相比較的情境" },
            { id: "score-export", name: "成績紀錄、匯出 Excel", emoji: "📊", beers: 2,
              desc: "記錄每個學生的成績，可以匯出 Excel（只用座號，不收姓名）。", game: "教學平台的成績報表", classroom: "作業成績、學習歷程紀錄",
              fit: "要登記成績、追蹤進步", unfit: "純娛樂、活動用的遊戲" },
            { id: "zhuyin-tts", name: "注音／語音朗讀", emoji: "🔊", beers: 2,
              desc: "文字加上注音，或可以按按鈕聽朗讀。", game: "兒童學習 App 的朗讀功能", classroom: "低年級、閱讀困難的學生也能玩",
              fit: "國小低中年級、特教需求", unfit: "國中以上、文字很少的遊戲" },
            { id: "offline-play", name: "可以離線玩", emoji: "📶", beers: 2,
              desc: "第一次開過之後，沒有網路也能玩。", game: "可離線的單機手機遊戲", classroom: "網路不穩的教室、戶外活動",
              fit: "學校網路不穩、校外教學", unfit: "需要連線上傳成績的玩法（離線時無法上傳）" },
            { id: "teacher-edit", name: "老師日後可以自己改題目", emoji: "🛠️", beers: 3,
              desc: "提供簡單的方式，讓老師之後自己換題目、改內容。", game: "可自訂關卡的遊戲", classroom: "下學期換單元還能繼續用",
              fit: "想長期使用、每學期換內容", unfit: "只用一次的活動" }
          ]
        }
      ]
    },

    /* ---------- 步驟 10 ---------- */
    {
      id: "summary",
      title: "統整確認",
      navTitle: "統整確認",
      intro: "最後一步：逐項確認你的選擇，讓 AI 幫你檢查有沒有漏掉的地方，然後送出。",
      aiExamples: ["總瓶數是怎麼算的？", "送出之後還可以修改嗎？"],
      fields: []
    }
  ];

  window.OPTIONS = {
    designer: DESIGNER,
    steps: steps,
    /* 遊戲目的有這些時，內容步驟用完整版（教學用） */
    fullContentPurposes: ["teach-new", "review-quiz"],
    beerNote: "最後瓶數以設計師評估為準",
    /* 統整表的列（順序與架構檔相同） */
    summaryRows: [
      { key: "purpose", section: "遊戲目的", stepId: "purpose" },
      { key: "content", section: "內容", stepId: "content" },
      { key: "context", section: "使用情境", stepId: "context" },
      { key: "connection", section: "連線", stepId: "context" },
      { key: "gameplay", section: "玩法", stepId: "gameplay" },
      { key: "interaction", section: "互動方式", stepId: "interaction" },
      { key: "dimension", section: "2D／3D", stepId: "dimension" },
      { key: "style", section: "畫風", stepId: "style" },
      { key: "extras", section: "加值功能", stepId: "extras" }
    ],
    upload: { maxBytes: 10 * 1024 * 1024, maxFiles: 10 }
  };
})();
