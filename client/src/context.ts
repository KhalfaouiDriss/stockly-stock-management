import { createContext, useContext } from 'react';
import type { Workspace, ModalState } from './types';
export type AppContextType = {
  data: Workspace;
  open: (modal: ModalState) => void;
  money: (n: string | number) => string;
  date: (s: string) => string;
  notify: (message: string, error?: boolean) => void;
  refresh: () => Promise<void>;
};
export const AppContext = createContext<AppContextType>(null!);
export const useApp = () => useContext(AppContext);
