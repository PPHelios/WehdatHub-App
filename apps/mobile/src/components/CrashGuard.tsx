import React from 'react';
import { currentLang } from '../auth';
import { reportError } from '../errorReport';
import { fixLabel } from '../hotUpdater';
import { t } from '../i18n';
import { Button } from './Button';
import { MessageScreen } from './MessageScreen';

/**
 * A page that breaks shows a message instead of a white screen. One exception: a quick fix that breaks before the app has
 * opened once is let through, so the phone sees the crash and goes back to the version before it.
 */
export class CrashGuard extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  private opened = false;

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidMount() {
    this.opened = !this.state.error;
  }

  componentDidCatch(error: Error) {
    reportError(error, 'render');
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (!this.opened && fixLabel()) throw error;
    const lang = currentLang();
    return (
      <MessageScreen testID="crash-screen" title={t(lang, 'crashTitle')} hint={t(lang, 'crashHint')}>
        <Button label={t(lang, 'crashBtn')} onPress={() => this.setState({ error: null })} />
      </MessageScreen>
    );
  }
}
