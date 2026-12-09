// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';
import { focusManager, onlineManager } from '@tanstack/react-query';

export function useConnection() {
  const [connection, setConnection] = useState({ offline: false, verifiedAfter: 0 });
  useEffect(() => {
    let listening = true;
    let receivedEvent = false;
    let offline = false;
    const update = (network: Network.NetworkState) => {
      if (network.isConnected === undefined && network.type === undefined) return;
      // Do not treat isInternetReachable === false as offline: Android frequently
      // leaves NET_CAPABILITY_VALIDATED false behind VPNs, private DNS, or emulators
      // while synapsecity.sbs is reachable, which would freeze React Query fetches.
      const nextOffline = network.isConnected === false || network.type === Network.NetworkStateType.NONE;
      if (nextOffline !== offline) {
        offline = nextOffline;
        setConnection({ offline, verifiedAfter: nextOffline ? Date.now() : 0 });
      }
      onlineManager.setOnline(!nextOffline);
    };
    const network = Network.addNetworkStateListener((state) => {
      receivedEvent = true;
      update(state);
    });
    void Network.getNetworkStateAsync().then((state) => {
      if (listening && !receivedEvent) update(state);
    }).catch(() => undefined);

    const app = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => {
      listening = false;
      network.remove();
      app.remove();
    };
  }, []);
  return connection;
}
