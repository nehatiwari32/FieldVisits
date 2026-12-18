import React from 'react';
import ReactTestRenderer, {act} from 'react-test-renderer';
import {Alert, Image, TextInput} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import {launchCamera, launchImageLibrary} from 'react-native-image-picker';
import App from '../App';
import {SignalBanner} from '../src/components/SignalBanner';
import {VisitCard} from '../src/components/VisitCard';
import {LogVisitScreen} from '../src/screens/LogVisitScreen';
import {TodayVisitsScreen} from '../src/screens/TodayVisitsScreen';
import * as syncClient from '../src/services/syncClient';
import {Visit} from '../src/types/visit';

function flattenTextChildren(children: unknown): string {
  if (children == null || typeof children === 'boolean') {
    return '';
  }
  if (Array.isArray(children)) {
    return children.map(flattenTextChildren).join('');
  }
  if (typeof children === 'string' || typeof children === 'number') {
    return String(children);
  }
  return '';
}

function getAllText(root: ReactTestRenderer.ReactTestInstance): string {
  return root
    .findAllByType('Text' as unknown as React.ComponentType)
    .map(node => flattenTextChildren(node.props.children))
    .join(' ');
}

function findPressableButtons(root: ReactTestRenderer.ReactTestInstance) {
  return root.findAll(
    node =>
      node.props.accessibilityRole === 'button' &&
      typeof node.props.onPress === 'function',
  );
}

function flushMicrotasks(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 0));
}

describe('SignalBanner', () => {
  test('renders online, offline, simulated offline, and flaky states and triggers mode selection', () => {
    const onSelectMode = jest.fn();

    let tree!: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      tree = ReactTestRenderer.create(
        <SignalBanner
          networkMode="auto"
          isDeviceConnected={true}
          isOnline={true}
          onSelectMode={onSelectMode}
        />,
      );
    });
    expect(getAllText(tree.root)).toContain('Signal strong');

    act(() => {
      tree.update(
        <SignalBanner
          networkMode="offline"
          isDeviceConnected={true}
          isOnline={false}
          onSelectMode={onSelectMode}
        />,
      );
    });
    expect(getAllText(tree.root)).toContain('Offline (simulated)');

    act(() => {
      tree.update(
        <SignalBanner
          networkMode="auto"
          isDeviceConnected={false}
          isOnline={false}
          onSelectMode={onSelectMode}
        />,
      );
    });
    expect(getAllText(tree.root)).toContain('No signal — saving visits on phone');

    act(() => {
      tree.update(
        <SignalBanner
          networkMode="flaky"
          isDeviceConnected={true}
          isOnline={true}
          onSelectMode={onSelectMode}
        />,
      );
    });
    expect(getAllText(tree.root)).toContain('Flaky signal sim');

    const buttons = findPressableButtons(tree.root);
    act(() => {
      buttons[1].props.onPress();
    });
    expect(onSelectMode).toHaveBeenCalledWith('offline');
  });
});

describe('VisitCard', () => {
  const baseVisit: Visit = {
    id: 'v1',
    shopName: 'Kiran Provision Store',
    outcome: 'sale_made',
    note: 'Paid cash',
    createdAt: '2026-12-18T10:15:00.000Z',
    visitDate: '2026-12-18',
    syncStatus: 'pending',
    syncAttempts: 0,
  };

  test('renders pending, syncing, synced, and failed states with retry action and photo', () => {
    const onRetry = jest.fn();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    act(() => {
      tree = ReactTestRenderer.create(
        <VisitCard visit={baseVisit} onRetry={onRetry} />,
      );
    });
    expect(getAllText(tree.root)).toContain('Saved on phone — waiting to sync');

    act(() => {
      tree.update(
        <VisitCard
          visit={{...baseVisit, syncStatus: 'syncing'}}
          onRetry={onRetry}
        />,
      );
    });
    expect(getAllText(tree.root)).toContain('Syncing to server...');

    act(() => {
      tree.update(
        <VisitCard
          visit={{
            ...baseVisit,
            syncStatus: 'synced',
            syncedAt: '2026-12-18T10:16:00.000Z',
            photoUri: 'file:///tmp/front.jpg',
          }}
          onRetry={onRetry}
        />,
      );
    });
    expect(getAllText(tree.root)).toContain('Synced');
    expect(tree.root.findAllByType(Image)).toHaveLength(1);

    act(() => {
      tree.update(
        <VisitCard
          visit={{
            ...baseVisit,
            syncStatus: 'failed',
            syncAttempts: 2,
            lastSyncError: '503 drop',
          }}
          onRetry={onRetry}
        />,
      );
    });
    expect(getAllText(tree.root)).toContain('Sync failed (2x)');
    expect(getAllText(tree.root)).toContain('503 drop');

    const retryBtn = findPressableButtons(tree.root)[0];
    act(() => {
      retryBtn.props.onPress();
    });
    expect(onRetry).toHaveBeenCalledWith('v1');
  });
});

describe('TodayVisitsScreen', () => {
  test('renders loading state, empty state, and visit list with sync button', () => {
    const onPressLogVisit = jest.fn();
    const onSyncAll = jest.fn();

    let tree!: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      tree = ReactTestRenderer.create(
        <TodayVisitsScreen
          visits={[]}
          totalTodayCount={0}
          syncedTodayCount={0}
          unsyncedTodayCount={0}
          isLoading={true}
          isSyncing={false}
          networkMode="auto"
          isDeviceConnected={true}
          isOnline={true}
          onSelectNetworkMode={jest.fn()}
          onPressLogVisit={onPressLogVisit}
          onSyncAll={onSyncAll}
          onRetryVisit={jest.fn()}
        />,
      );
    });
    expect(getAllText(tree.root)).toContain('Loading saved visits...');

    act(() => {
      tree.update(
        <TodayVisitsScreen
          visits={[]}
          totalTodayCount={0}
          syncedTodayCount={0}
          unsyncedTodayCount={0}
          isLoading={false}
          isSyncing={false}
          networkMode="auto"
          isDeviceConnected={true}
          isOnline={true}
          onSelectNetworkMode={jest.fn()}
          onPressLogVisit={onPressLogVisit}
          onSyncAll={onSyncAll}
          onRetryVisit={jest.fn()}
        />,
      );
    });
    expect(getAllText(tree.root)).toContain('No visits logged today');

    const visit: Visit = {
      id: 'v1',
      shopName: 'City Bakery',
      outcome: 'restock_needed',
      note: '',
      createdAt: '2026-12-18T11:00:00.000Z',
      visitDate: '2026-12-18',
      syncStatus: 'pending',
      syncAttempts: 0,
    };

    act(() => {
      tree.update(
        <TodayVisitsScreen
          visits={[visit]}
          totalTodayCount={1}
          syncedTodayCount={0}
          unsyncedTodayCount={1}
          isLoading={false}
          isSyncing={false}
          networkMode="auto"
          isDeviceConnected={true}
          isOnline={true}
          onSelectNetworkMode={jest.fn()}
          onPressLogVisit={onPressLogVisit}
          onSyncAll={onSyncAll}
          onRetryVisit={jest.fn()}
        />,
      );
    });

    const text = getAllText(tree.root);
    expect(text).toContain('1 visit today');
    expect(text).toContain('0 synced · 1 queued');
    expect(text).toContain('Sync (1)');
  });
});

describe('LogVisitScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('validates empty shop name, shows offline notice, handles photos, and submits form', async () => {
    const onSave = jest.fn(async () => {});
    const onCancel = jest.fn();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    let tree!: ReactTestRenderer.ReactTestRenderer;
    act(() => {
      tree = ReactTestRenderer.create(
        <LogVisitScreen isOnline={false} onCancel={onCancel} onSave={onSave} />,
      );
    });

    expect(getAllText(tree.root)).toContain('No signal right now');

    const findButtonByLabel = (label: string) =>
      findPressableButtons(tree.root).find(node =>
        getAllText(node).includes(label),
      )!;

    // Submit empty form -> validation error
    await act(async () => {
      await findButtonByLabel('Save Visit').props.onPress();
    });
    expect(getAllText(tree.root)).toContain('Please enter the shop name');
    expect(onSave).not.toHaveBeenCalled();

    // Enter shop name, note, and select Restock Needed outcome
    const inputs = tree.root.findAllByType(TextInput);
    act(() => {
      inputs[0].props.onChangeText('  Sharma Traders  ');
      inputs[1].props.onChangeText('  Needs 5 boxes  ');
      findButtonByLabel('Restock Needed').props.onPress();
    });

    // Camera unavailable -> shows friendly alert
    (launchCamera as jest.Mock).mockResolvedValueOnce({
      errorCode: 'camera_unavailable',
    });
    await act(async () => {
      await findButtonByLabel('Take Photo').props.onPress();
    });
    expect(alertSpy).toHaveBeenCalledWith(
      'Photo unavailable',
      expect.stringContaining('Camera is not available'),
    );

    // Choose from library attaches photo, then Remove photo clears it, then re-attach
    (launchImageLibrary as jest.Mock).mockResolvedValueOnce({
      assets: [{uri: 'file:///tmp/shop-front.jpg'}],
    });
    await act(async () => {
      await findButtonByLabel('Choose from Library').props.onPress();
    });
    expect(tree.root.findAllByType(Image)).toHaveLength(1);

    act(() => {
      findButtonByLabel('Remove photo').props.onPress();
    });
    expect(tree.root.findAllByType(Image)).toHaveLength(0);

    (launchImageLibrary as jest.Mock).mockResolvedValueOnce({
      assets: [{uri: 'file:///tmp/shop-front-2.jpg'}],
    });
    await act(async () => {
      await findButtonByLabel('Choose from Library').props.onPress();
    });

    await act(async () => {
      await findButtonByLabel('Save Visit').props.onPress();
    });

    expect(onSave).toHaveBeenCalledWith({
      shopName: 'Sharma Traders',
      outcome: 'restock_needed',
      note: 'Needs 5 boxes',
      photoUri: 'file:///tmp/shop-front-2.jpg',
    });

    alertSpy.mockRestore();
  });
});

describe('App end-to-end flow', () => {
  test('logs a visit offline, returns to TodayVisitsScreen, and persists to AsyncStorage', async () => {
    await (AsyncStorage as unknown as {clear: () => Promise<void>}).clear();
    (NetInfo.fetch as jest.Mock).mockResolvedValue({
      isConnected: false,
      isInternetReachable: false,
    });
    (NetInfo.addEventListener as jest.Mock).mockReturnValue(jest.fn());
    jest.spyOn(syncClient, 'uploadVisitStub').mockResolvedValue({
      serverId: 'srv_e2e',
      syncedAt: new Date().toISOString(),
    });

    let tree!: ReactTestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = ReactTestRenderer.create(<App />);
      await flushMicrotasks();
    });

    expect(getAllText(tree.root)).toContain("Today's Visits");

    const logBtn = findPressableButtons(tree.root).find(node =>
      getAllText(node).includes('+ Log a Visit'),
    )!;
    act(() => {
      logBtn.props.onPress();
    });

    expect(getAllText(tree.root)).toContain('Log a Visit');

    const inputs = tree.root.findAllByType(TextInput);
    act(() => {
      inputs[0].props.onChangeText('E2E Corner Store');
      inputs[1].props.onChangeText('Saved offline');
    });

    const saveBtn = findPressableButtons(tree.root).find(node =>
      getAllText(node).includes('Save Visit'),
    )!;
    await act(async () => {
      await saveBtn.props.onPress();
      await flushMicrotasks();
    });

    const homeText = getAllText(tree.root);
    expect(homeText).toContain('E2E Corner Store');
    expect(homeText).toContain('Saved on phone — waiting to sync');
  });
});
