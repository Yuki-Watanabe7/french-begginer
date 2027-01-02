import { useEffect, useState } from 'react'
import './app.css'
import { ModeSelector } from './components/ModeSelector'
import { TutorFlow } from './components/TutorFlow'
import { NounArticleCard } from './components/NounArticleCard'
import { NounArticleSessionResult } from './components/NounArticleSessionResult'
import { NounCategorySelector } from './components/NounCategorySelector'
import { NounGenderCard } from './components/NounGenderCard'
import { NounSessionResult } from './components/NounSessionResult'
import { QuizCard } from './components/QuizCard'
import { QuizSettings } from './components/QuizSettings'
import { SessionResult } from './components/SessionResult'
import { VerbGroupSelector } from './components/VerbGroupSelector'
import { useNounArticleQuiz } from './hooks/useNounArticleQuiz'
import { useNounQuiz } from './hooks/useNounQuiz'
import { useQuiz } from './hooks/useQuiz'

type AppMode = 'mode-select' | 'verb' | 'noun' | 'noun_article' | 'tutor'

function currentMode(): AppMode {
  const mode = window.location.hash.slice(1)
  if (mode === 'verb' || mode === 'noun' || mode === 'noun_article' || mode === 'tutor') {
    return mode
  }
  return 'mode-select'
}

export default function App() {
  const [appMode, setAppMode] = useState(currentMode)

  useEffect(() => {
    const onNavigate = () => setAppMode(currentMode())
    window.addEventListener('popstate', onNavigate)
    return () => window.removeEventListener('popstate', onNavigate)
  }, [])

  const navigate = (mode: AppMode) => {
    if (mode === 'mode-select') {
      if (window.history.state?.fromHome) {
        window.history.back()
        return
      }
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
    } else {
      window.history.pushState({ fromHome: true }, '', `#${mode}`)
    }
    setAppMode(mode)
  }

  // モードを離れた後に届く回答や出題結果は、次の練習に持ち込まない。
  return <PracticeApp key={appMode} appMode={appMode} navigate={navigate} />
}

function PracticeApp({ appMode, navigate }: { appMode: AppMode; navigate: (mode: AppMode) => void }) {
  const verbQuiz = useQuiz()
  const nounQuiz = useNounQuiz()
  const nounArticleQuiz = useNounArticleQuiz()

  const handleBackToModeSelect = () => navigate('mode-select')

  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [verbQuiz.state.phase, nounQuiz.state.phase, nounArticleQuiz.state.phase])

  const verbNextLabel = (() => {
    const { state } = verbQuiz
    if (state.phase !== 'result') return '次の問題 →'
    if (state.isReviewPhase) {
      return state.reviewQueue.length === 0 ? '結果を見る →' : '次の問題 →'
    }
    if (state.questionNum >= state.sessionTotal) {
      return state.wrongAnswers.length > 0 ? '復習へ →' : '結果を見る →'
    }
    return '次の問題 →'
  })()

  const nounNextLabel = (() => {
    const { state } = nounQuiz
    if (state.phase !== 'result') return '次の問題 →'
    if (state.isReviewPhase) {
      return state.reviewQueue.length === 0 ? '結果を見る →' : '次の問題 →'
    }
    if (state.questionNum >= state.sessionTotal) {
      return state.wrongAnswers.length > 0 ? '復習へ →' : '結果を見る →'
    }
    return '次の問題 →'
  })()

  const nounArticleNextLabel = (() => {
    const { state } = nounArticleQuiz
    if (state.phase !== 'result') return '次の問題 →'
    if (state.isReviewPhase) {
      return state.reviewQueue.length === 0 ? '結果を見る →' : '次の問題 →'
    }
    if (state.questionNum >= state.sessionTotal) {
      return state.wrongAnswers.length > 0 ? '復習へ →' : '結果を見る →'
    }
    return '次の問題 →'
  })()

  return (
    <div className="practice-app">
      <header>
        <h1>フランス語練習</h1>
        {appMode !== 'mode-select' && (
          <button type="button" onClick={handleBackToModeSelect}>ホーム</button>
        )}
      </header>

      <main>
        {appMode === 'mode-select' && (
          <ModeSelector
            onSelectVerb={() => navigate('verb')}
            onSelectNoun={() => navigate('noun')}
            onSelectNounArticle={() => navigate('noun_article')}
            onSelectTutor={() => navigate('tutor')}
          />
        )}

        {appMode === 'tutor' && (
          <TutorFlow onBack={handleBackToModeSelect} />
        )}

        {/* 動詞活用練習 */}
        {appMode === 'verb' && verbQuiz.state.phase === 'setup' && (
          <VerbGroupSelector onSelect={verbQuiz.selectGroup} />
        )}
        {appMode === 'verb' && verbQuiz.state.phase === 'quiz-settings' && (
          <QuizSettings
            onStart={size => { void verbQuiz.startSession(size) }}
            onBack={verbQuiz.backToSetup}
          />
        )}
        {appMode === 'verb' && verbQuiz.state.phase === 'loading' && (
          <p style={styles.msg}>読み込み中...</p>
        )}
        {appMode === 'verb' && verbQuiz.state.phase === 'error' && (
          <div style={styles.errorBox}>
            <p>{verbQuiz.state.error}</p>
            <button style={styles.retryBtn} onClick={verbQuiz.retryLoad}>再試行</button>
          </div>
        )}
        {appMode === 'verb' &&
          (verbQuiz.state.phase === 'answering' || verbQuiz.state.phase === 'result') &&
          verbQuiz.state.question && (
            <QuizCard
              question={verbQuiz.state.question}
              input={verbQuiz.state.input}
              result={verbQuiz.state.result}
              inputRef={verbQuiz.inputRef}
              onInputChange={verbQuiz.setInput}
              onSubmit={verbQuiz.submit}
              onNext={() => { void verbQuiz.nextQuestion() }}
              questionNum={verbQuiz.state.questionNum}
              sessionTotal={verbQuiz.state.sessionTotal}
              isReviewPhase={verbQuiz.state.isReviewPhase}
              nextLabel={verbNextLabel}
            />
          )}
        {appMode === 'verb' && verbQuiz.state.phase === 'session-result' && (
          <SessionResult
            firstCorrectCount={verbQuiz.state.firstCorrectCount}
            reviewCorrectCount={verbQuiz.state.reviewCorrectCount}
            unresolvedCount={Math.max(0, verbQuiz.state.wrongAnswers.length - verbQuiz.state.reviewCorrectCount)}
            wrongAnswers={verbQuiz.state.wrongAnswers}
            normalSessionTotal={verbQuiz.state.normalSessionTotal}
            onRetry={() => { void verbQuiz.startNewSession() }}
            onBackToSetup={handleBackToModeSelect}
          />
        )}

        {/* 名詞の性クイズ */}
        {appMode === 'noun' && nounQuiz.state.phase === 'noun-filter' && (
          <NounCategorySelector
            onSelect={nounQuiz.selectFilter}
            onBack={handleBackToModeSelect}
          />
        )}
        {appMode === 'noun' && nounQuiz.state.phase === 'quiz-settings' && (
          <QuizSettings
            onStart={size => { void nounQuiz.startSession(size) }}
            onBack={nounQuiz.backToFilter}
          />
        )}
        {appMode === 'noun' && nounQuiz.state.phase === 'loading' && (
          <p style={styles.msg}>読み込み中...</p>
        )}
        {appMode === 'noun' && nounQuiz.state.phase === 'error' && (
          <div style={styles.errorBox}>
            <p>{nounQuiz.state.error}</p>
            <button style={styles.retryBtn} onClick={nounQuiz.retryLoad}>再試行</button>
          </div>
        )}
        {appMode === 'noun' &&
          (nounQuiz.state.phase === 'answering' || nounQuiz.state.phase === 'result') &&
          nounQuiz.state.question && (
            <NounGenderCard
              question={nounQuiz.state.question}
              result={nounQuiz.state.result}
              onAnswer={gender => { void nounQuiz.submit(gender) }}
              onNext={() => { void nounQuiz.nextQuestion() }}
              questionNum={nounQuiz.state.questionNum}
              sessionTotal={nounQuiz.state.sessionTotal}
              isReviewPhase={nounQuiz.state.isReviewPhase}
              nextLabel={nounNextLabel}
            />
          )}
        {appMode === 'noun' && nounQuiz.state.phase === 'session-result' && (
          <NounSessionResult
            firstCorrectCount={nounQuiz.state.firstCorrectCount}
            reviewCorrectCount={nounQuiz.state.reviewCorrectCount}
            unresolvedCount={Math.max(0, nounQuiz.state.wrongAnswers.length - nounQuiz.state.reviewCorrectCount)}
            wrongAnswers={nounQuiz.state.wrongAnswers}
            normalSessionTotal={nounQuiz.state.normalSessionTotal}
            onRetry={() => { void nounQuiz.startNewSession() }}
            onBackToSetup={handleBackToModeSelect}
          />
        )}

        {/* 冠詞付き名詞クイズ */}
        {appMode === 'noun_article' && nounArticleQuiz.state.phase === 'noun-filter' && (
          <NounCategorySelector
            onSelect={nounArticleQuiz.selectFilter}
            onBack={handleBackToModeSelect}
          />
        )}
        {appMode === 'noun_article' && nounArticleQuiz.state.phase === 'quiz-settings' && (
          <QuizSettings
            onStart={size => { void nounArticleQuiz.startSession(size) }}
            onBack={nounArticleQuiz.backToFilter}
          />
        )}
        {appMode === 'noun_article' && nounArticleQuiz.state.phase === 'loading' && (
          <p style={styles.msg}>読み込み中...</p>
        )}
        {appMode === 'noun_article' && nounArticleQuiz.state.phase === 'error' && (
          <div style={styles.errorBox}>
            <p>{nounArticleQuiz.state.error}</p>
            <button style={styles.retryBtn} onClick={nounArticleQuiz.retryLoad}>再試行</button>
          </div>
        )}
        {appMode === 'noun_article' &&
          (nounArticleQuiz.state.phase === 'answering' || nounArticleQuiz.state.phase === 'result') &&
          nounArticleQuiz.state.question && (
            <NounArticleCard
              question={nounArticleQuiz.state.question}
              input={nounArticleQuiz.state.input}
              result={nounArticleQuiz.state.result}
              inputRef={nounArticleQuiz.inputRef}
              onInputChange={nounArticleQuiz.setInput}
              onSubmit={() => { void nounArticleQuiz.submit() }}
              onNext={() => { void nounArticleQuiz.nextQuestion() }}
              questionNum={nounArticleQuiz.state.questionNum}
              sessionTotal={nounArticleQuiz.state.sessionTotal}
              isReviewPhase={nounArticleQuiz.state.isReviewPhase}
              nextLabel={nounArticleNextLabel}
            />
          )}
        {appMode === 'noun_article' && nounArticleQuiz.state.phase === 'session-result' && (
          <NounArticleSessionResult
            firstCorrectCount={nounArticleQuiz.state.firstCorrectCount}
            reviewCorrectCount={nounArticleQuiz.state.reviewCorrectCount}
            unresolvedCount={Math.max(0, nounArticleQuiz.state.wrongAnswers.length - nounArticleQuiz.state.reviewCorrectCount)}
            wrongAnswers={nounArticleQuiz.state.wrongAnswers}
            normalSessionTotal={nounArticleQuiz.state.normalSessionTotal}
            onRetry={() => { void nounArticleQuiz.startNewSession() }}
            onBackToSetup={handleBackToModeSelect}
          />
        )}
      </main>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  msg: {
    textAlign: 'center',
    color: '#666',
    fontSize: 16,
    marginTop: 40,
  },
  errorBox: {
    textAlign: 'center',
    padding: 24,
    background: '#fff',
    borderRadius: 16,
    boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
  },
  retryBtn: {
    marginTop: 12,
    padding: '10px 24px',
    fontSize: 16,
    borderRadius: 10,
    border: 'none',
    background: '#1a56d6',
    color: '#fff',
    cursor: 'pointer',
  },
}
