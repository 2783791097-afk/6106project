import { useContext } from 'react';
import { AppContext } from '../context/AppContext.jsx';

export function useEscrowApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useEscrowApp must be used inside an AppProvider.');
  }
  return ctx;
}
