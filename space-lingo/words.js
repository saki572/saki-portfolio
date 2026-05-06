// 単語データバンク
// レベル: 1(初級), 2(中級), 3(上級)

const wordDatabase = {
    en: [
        { id: 'en_1', text: 'Apple', meaning: 'りんご', level: 1 },
        { id: 'en_2', text: 'Star', meaning: '星', level: 1 },
        { id: 'en_3', text: 'Space', meaning: '宇宙', level: 1 },
        { id: 'en_4', text: 'Gravity', meaning: '重力', level: 2 },
        { id: 'en_5', text: 'Galaxy', meaning: '銀河', level: 2 },
        { id: 'en_6', text: 'Planet', meaning: '惑星', level: 2 },
        { id: 'en_7', text: 'Astronaut', meaning: '宇宙飛行士', level: 3 },
        { id: 'en_8', text: 'Meteor', meaning: '流星', level: 3 },
        { id: 'en_9', text: 'Orbit', meaning: '軌道', level: 3 },
        { id: 'en_10', text: 'Sun', meaning: '太陽', level: 1 },
        { id: 'en_11', text: 'Moon', meaning: '月', level: 1 },
        { id: 'en_12', text: 'Earth', meaning: '地球', level: 1 },
        { id: 'en_13', text: 'Comet', meaning: '彗星', level: 3 },
        { id: 'en_14', text: 'Universe', meaning: '宇宙全体', level: 2 },
        { id: 'en_15', text: 'Rocket', meaning: 'ロケット', level: 1 }
    ],
    zh: [
        { id: 'zh_1', text: '苹果 (Píngguǒ)', meaning: 'りんご', level: 1 },
        { id: 'zh_2', text: '星星 (Xīngxīng)', meaning: '星', level: 1 },
        { id: 'zh_3', text: '太空 (Tàikōng)', meaning: '宇宙', level: 1 },
        { id: 'zh_4', text: '重力 (Zhònglì)', meaning: '重力', level: 2 },
        { id: 'zh_5', text: '银河 (Yínhé)', meaning: '銀河', level: 2 },
        { id: 'zh_6', text: '行星 (Xíngxīng)', meaning: '惑星', level: 2 },
        { id: 'zh_7', text: '宇航员 (Yǔhángyuán)', meaning: '宇宙飛行士', level: 3 },
        { id: 'zh_8', text: '流星 (Liúxīng)', meaning: '流星', level: 3 },
        { id: 'zh_9', text: '轨道 (Guǐdào)', meaning: '軌道', level: 3 },
        { id: 'zh_10', text: '太阳 (Tàiyáng)', meaning: '太陽', level: 1 },
        { id: 'zh_11', text: '月亮 (Yuèliàng)', meaning: '月', level: 1 },
        { id: 'zh_12', text: '地球 (Dìqiú)', meaning: '地球', level: 1 }
    ],
    ko: [
        { id: 'ko_1', text: '사과 (Sagwa)', meaning: 'りんご', level: 1 },
        { id: 'ko_2', text: '별 (Byeol)', meaning: '星', level: 1 },
        { id: 'ko_3', text: '우주 (Uju)', meaning: '宇宙', level: 1 },
        { id: 'ko_4', text: '중력 (Jungryeok)', meaning: '重力', level: 2 },
        { id: 'ko_5', text: '은하 (Eunha)', meaning: '銀河', level: 2 },
        { id: 'ko_6', text: '행성 (Haengseong)', meaning: '惑星', level: 2 },
        { id: 'ko_7', text: '우주비행사 (Ujubihaengsa)', meaning: '宇宙飛行士', level: 3 },
        { id: 'ko_8', text: '유성 (Yuseong)', meaning: '流星', level: 3 },
        { id: 'ko_9', text: '궤도 (Gwedo)', meaning: '軌道', level: 3 },
        { id: 'ko_10', text: '태양 (Taeyang)', meaning: '太陽', level: 1 },
        { id: 'ko_11', text: '달 (Dal)', meaning: '月', level: 1 },
        { id: 'ko_12', text: '지구 (Jigu)', meaning: '地球', level: 1 }
    ]
};

// Spaced Repetition用の状態管理
// ミスした単語は出現確率を上げるためのウェイトを持たせる
class WordManager {
    constructor(language, levelStr) {
        this.language = language;
        
        let targetLevel = 1;
        if (levelStr === 'normal') targetLevel = 2;
        if (levelStr === 'hard') targetLevel = 3;

        // 指定レベル以下の単語をすべて取得
        this.allWords = wordDatabase[language].filter(w => w.level <= targetLevel);
        
        // 学習状態 (id -> weight)
        this.learningState = {};
        this.allWords.forEach(w => {
            this.learningState[w.id] = 1.0; // 初期ウェイト
        });
    }

    getWordById(id) {
        return this.allWords.find(w => w.id === id);
    }

    // Spaced Repetition: ミスした単語のウェイトを増やす
    recordMistake(wordId) {
        if(this.learningState[wordId]) {
            this.learningState[wordId] += 2.0; // 出現しやすくする
        }
    }

    // 正解した単語のウェイトを少し減らす
    recordSuccess(wordId) {
        if(this.learningState[wordId]) {
            this.learningState[wordId] = Math.max(0.5, this.learningState[wordId] - 0.5);
        }
    }

    // 重み付きランダムで次のターゲット単語を選ぶ
    getNextTargetWord() {
        let totalWeight = 0;
        this.allWords.forEach(w => {
            totalWeight += this.learningState[w.id];
        });

        let random = Math.random() * totalWeight;
        let sum = 0;
        for (let w of this.allWords) {
            sum += this.learningState[w.id];
            if (random <= sum) {
                return w;
            }
        }
        return this.allWords[0];
    }

    // ダミー単語をいくつか取得する（ターゲット以外の単語）
    getDummyWords(targetId, count) {
        let dummies = this.allWords.filter(w => w.id !== targetId);
        // シャッフル
        for (let i = dummies.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [dummies[i], dummies[j]] = [dummies[j], dummies[i]];
        }
        return dummies.slice(0, count);
    }
}
