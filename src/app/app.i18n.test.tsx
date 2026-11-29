import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { BestWindowsCard } from '../features/plan/BestWindowsCard';
import { getDefaultPersistedState, savePersistedState } from '../state/persist';
import { useAppStore } from '../state/store';
import { NAV_TABS } from './types';
import { App } from './App';

const hourly = [
  { hour: 0, pm25: 120, aqi: 180 },
  { hour: 1, pm25: 140, aqi: 195 },
];

beforeEach(() => {
  window.localStorage.clear();
  useAppStore.setState({ language: 'en', airData: null, plan: null, aiKey: '' });
});

describe('Localized shell and loading states', () => {
  it('announces the loading fallback and navigation landmark in Hindi', async () => {
    const defaults = getDefaultPersistedState();
    savePersistedState({ profile: defaults.profile, language: 'hi', selectedCity: null });
    useAppStore.setState({ language: 'hi' });
    render(<App />);

    expect(screen.getByRole('navigation', { name: 'एप्लिकेशन अनुभाग' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'वायु गुणवत्ता कार्यक्षेत्र लोड हो रहा है...',
    );
    await waitFor(() => expect(screen.queryByText(/कार्यक्षेत्र लोड/)).not.toBeInTheDocument());
  });

  it('moves focus to the target panel heading after in-app navigation', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole('tab', { name: 'Exposure Budget & Plan' }));
    await user.click(await screen.findByRole('button', { name: /1\) Location & Air/ }));

    await waitFor(() => expect(document.activeElement?.id).toBe('location-panel-heading'));
    expect(screen.getByRole('tab', { name: 'Location & Air' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });
});

describe('Localized chart labels', () => {
  it('renders Hindi chart title, toggle, and table headers', async () => {
    const user = userEvent.setup();
    render(<BestWindowsCard windows={[]} hourly={hourly} lang="hi" />);

    expect(screen.getAllByText('24 घंटे का PM2.5 पूर्वानुमान').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'डेटा तालिका दिखाएं' }));

    expect(screen.getByRole('columnheader', { name: 'घंटा' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'चार्ट दिखाएं' })).toBeInTheDocument();
  });

  it('renders the localized empty message when no hourly series exists', () => {
    render(<BestWindowsCard windows={[]} hourly={[]} lang="hi" />);
    expect(screen.getByText('घंटेवार डेटा उपलब्ध नहीं है।')).toBeInTheDocument();
  });
});

describe('Navigation focus targets', () => {
  it('resolves every tab panel heading id to a rendered heading', async () => {
    const user = userEvent.setup();
    render(<App />);

    for (const tab of NAV_TABS) {
      const label = tab.labelKey;
      expect(label).toBeTruthy();
      const tabButton = document.getElementById(`tab-${tab.id}`);
      expect(tabButton).not.toBeNull();
      if (tabButton) await user.click(tabButton);
      await waitFor(() => expect(document.getElementById(tab.panelHeadingId)).not.toBeNull());
    }
  });
});
