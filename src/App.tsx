import {
  AlertCircle,
  Camera,
  CheckCircle2,
  ChevronDown,
  Download,
  Eraser,
  FileText,
  Layers,
  LayoutGrid,
  LogOut,
  Package,
  Printer,
  Scissors,
  ShieldCheck,
  SquareDashed,
  Tag,
  Type,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { ClientsSection } from './components/ClientsSection';
import { FinanceSection } from './components/FinanceSection';
import { FluireLogo } from './components/FluireLogo';
import { LoginPage } from './components/LoginPage';
import { OrdersSection } from './components/OrdersSection';
import { PrintSheet } from './components/PrintSheet';
import { ProductsSection } from './components/ProductsSection';
import { QuoteDocument } from './components/QuoteDocument';
import { QuotesSection } from './components/QuotesSection';
import { RetroPhotosSection } from './components/RetroPhotosSection';
import { RetroPrintSheets } from './components/RetroPrintSheets';
import { SheetPreview } from './components/SheetPreview';
import { SlotEditorPanel } from './components/SlotEditorPanel';
import {
  loadClients,
  loadProducts,
  saveClients,
  saveProducts,
  type CatalogProduct,
  type ClientRecord,
  type CreateClientInput,
  type CreateProductInput,
} from './lib/catalog';
import {
  createClientOnServer,
  createProductOnServer,
  deleteClientOnServer,
  deleteProductOnServer,
  fetchClients,
  fetchProducts,
  updateClientOnServer,
  updateProductOnServer,
} from './lib/catalogApi';
import {
  acceptQuoteLocally,
  finishOrderLocally,
  loadFinancialEntries,
  loadOrders,
  roundMoney,
  saveFinancialEntries,
  saveOrders,
  settleFinancialEntryLocally,
  type AcceptQuoteInput,
  type CreateFinancialEntryInput,
  type FinancialEntry,
  type FinishOrderInput,
  type Order,
  type OrderStatus,
  type SettleFinancialEntryInput,
} from './lib/finance';
import {
  acceptQuoteOnServer,
  createFinancialEntryOnServer,
  deleteFinancialEntryOnServer,
  deleteOrderOnServer,
  fetchFinancialEntries,
  fetchOrders,
  finishOrderOnServer,
  settleFinancialEntryOnServer,
  updateFinancialEntryOnServer,
  updateOrderStatusOnServer,
} from './lib/financeApi';
import type { RetroPhotoItem } from './lib/retroFormats';
import { ApiError, type DatabaseBackend } from './lib/apiClient';
import {
  clearAuthSession,
  createSessionFromUser,
  createUserAccount,
  createUserOnServer,
  deleteResetRequestOnServer,
  deleteUserAccount,
  deleteUserOnServer,
  fetchLogoFromServer,
  fetchResetRequestsFromServer,
  fetchUsersFromServer,
  loadAuthSession,
  loadResetRequests,
  loadUsers,
  saveAuthSession,
  saveLogoOnServer,
  saveResetRequests,
  saveUsers,
  updateResetRequestStatusOnServer,
  updateUserAccount,
  updateUserOnServer,
  type AuthSession,
  type CreateUserInput,
  type PasswordResetRequest,
  type UpdateUserPatch,
  type UserAccount,
  type UserMutationResult,
} from './lib/auth';
import {
  deleteSharedQuote,
  fetchSharedQuotes,
  QuoteConflictError,
  reserveSharedQuoteNumber,
  saveSharedQuote,
  syncLocalQuotesToServer,
  type QuoteStorageMode,
} from './lib/quoteApi';
import {
  createQuoteId,
  getTodayIsoDate,
  loadCustomLogo,
  loadQuotes,
  saveCustomLogo,
  saveQuotes,
  type Quote,
} from './lib/quotes';
import {
  clampContainTransform,
  DEFAULT_CROP_TRANSFORM,
  type CropTransform,
} from './lib/cropMath';
import {
  cloneSlotPhoto,
  isAcceptedImageFile,
  loadSlotPhotoFromFile,
  type SlotPhoto,
} from './lib/imageLoader';
import {
  BOTTOM_STRIP_MAX_LENGTH,
  GRID_HEIGHT_MM,
  GRID_WIDTH_MM,
  GUIDE_SIZE_MM,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  SLOT_HEIGHT_MM,
  SLOT_WIDTH_MM,
  TOTAL_SLOTS,
} from './lib/layout';
import { downloadSheetPdf } from './lib/pdfExport';

interface NoticeState {
  type: 'info' | 'warning' | 'success';
  text: string;
}

const ACCEPTED_INPUT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

export function App() {
  const [users, setUsers] = useState<UserAccount[]>(() => loadUsers());
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>(() =>
    loadResetRequests(),
  );
  const [currentSession, setCurrentSession] = useState<AuthSession | null>(() =>
    loadAuthSession(),
  );
  const [activeTab, setActiveTab] = useState<
    'producao' | 'cadastros' | 'orcamentos' | 'pedidos' | 'financeiro' | 'admin'
  >('producao');
  const [productionSubTab, setProductionSubTab] = useState<'moldes' | 'fotinhas-retro'>(
    'moldes',
  );
  const [cadastrosSubTab, setCadastrosSubTab] = useState<'produtos' | 'clientes'>(
    'produtos',
  );
  const [productionMenuOpen, setProductionMenuOpen] = useState<boolean>(false);
  const [cadastrosMenuOpen, setCadastrosMenuOpen] = useState<boolean>(false);
  const [retroPhotos, setRetroPhotos] = useState<RetroPhotoItem[]>([]);
  const [retroShowCutGuide, setRetroShowCutGuide] = useState<boolean>(true);
  const [quotes, setQuotes] = useState<Quote[]>(() => loadQuotes());
  const [products, setProducts] = useState<CatalogProduct[]>(() => loadProducts());
  const [clients, setClients] = useState<ClientRecord[]>(() => loadClients());
  const [orders, setOrders] = useState<Order[]>(() => loadOrders());
  const [financialEntries, setFinancialEntries] = useState<FinancialEntry[]>(() =>
    loadFinancialEntries(),
  );
  const [quoteStorageMode, setQuoteStorageMode] =
    useState<QuoteStorageMode>('local');
  const [isSyncingQuotes, setIsSyncingQuotes] = useState<boolean>(false);
  const [isSyncingCatalog, setIsSyncingCatalog] = useState<boolean>(false);
  const [isSyncingFinance, setIsSyncingFinance] = useState<boolean>(false);
  const [customLogoDataUrl, setCustomLogoDataUrl] = useState<string | null>(() =>
    loadCustomLogo(),
  );
  const [activePrintQuote, setActivePrintQuote] = useState<Quote | null>(null);
  const [slots, setSlots] = useState<(SlotPhoto | null)[]>(() =>
    Array.from({ length: TOTAL_SLOTS }, () => null),
  );
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [swapSourceIndex, setSwapSourceIndex] = useState<number | null>(null);
  const [showGuide5x5, setShowGuide5x5] = useState<boolean>(true);
  const [showCutOutline, setShowCutOutline] = useState<boolean>(false);
  const [stripEnabledDefault, setStripEnabledDefault] = useState<boolean>(false);
  const [defaultStripText, setDefaultStripText] = useState<string>('FluireStore');
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const multiInputRef = useRef<HTMLInputElement>(null);
  const singleInputRef = useRef<HTMLInputElement>(null);
  const pendingTargetSlotRef = useRef<number | null>(null);
  const productionMenuRef = useRef<HTMLDivElement>(null);
  const cadastrosMenuRef = useRef<HTMLDivElement>(null);
  const slotsRef = useRef(slots);
  slotsRef.current = slots;

  useEffect(() => {
    if (!productionMenuOpen && !cadastrosMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        productionMenuOpen &&
        productionMenuRef.current &&
        !productionMenuRef.current.contains(event.target as Node)
      ) {
        setProductionMenuOpen(false);
      }
      if (
        cadastrosMenuOpen &&
        cadastrosMenuRef.current &&
        !cadastrosMenuRef.current.contains(event.target as Node)
      ) {
        setCadastrosMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProductionMenuOpen(false);
        setCadastrosMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [productionMenuOpen, cadastrosMenuOpen]);

  useEffect(() => {
    return () => {
      for (const item of slotsRef.current) {
        if (item) {
          URL.revokeObjectURL(item.objectUrl);
        }
      }
    };
  }, []);

  const filledCount = slots.filter(Boolean).length;
  const emptyCount = TOTAL_SLOTS - filledCount;

  const handleMultiFiles = async (fileList: FileList | File[]) => {
    const allFiles = Array.from(fileList);
    if (allFiles.length === 0) return;

    const validFiles = allFiles.filter(isAcceptedImageFile);
    const invalidCount = allFiles.length - validFiles.length;

    const emptyIndices: number[] = [];
    for (let i = 0; i < TOTAL_SLOTS; i += 1) {
      if (!slots[i]) emptyIndices.push(i);
    }

    if (emptyIndices.length === 0) {
      const leftOut = validFiles.length;
      setNotice({
        type: 'warning',
        text:
          leftOut > 0
            ? `A folha já está completa (12/12). ${leftOut} ${
                leftOut === 1 ? 'foto ficou' : 'fotos ficaram'
              } de fora.`
            : 'Use apenas arquivos JPG, PNG ou WebP.',
      });
      return;
    }

    const toProcess = validFiles.slice(0, emptyIndices.length);
    const leftOutCount = validFiles.length - toProcess.length;

    const loaded = await Promise.all(
      toProcess.map(async (file) => {
        try {
          return await loadSlotPhotoFromFile(file, {
            stripEnabled: stripEnabledDefault,
            stripText: defaultStripText,
          });
        } catch {
          return null;
        }
      }),
    );

    const addedPhotos = loaded.filter((p): p is SlotPhoto => p !== null);

    if (addedPhotos.length > 0) {
      let firstAddedIdx: number | null = null;
      setSlots((prev) => {
        const next = [...prev];
        let cursor = 0;
        for (let i = 0; i < TOTAL_SLOTS && cursor < addedPhotos.length; i += 1) {
          if (!next[i]) {
            next[i] = addedPhotos[cursor];
            if (firstAddedIdx === null) firstAddedIdx = i;
            cursor += 1;
          }
        }
        return next;
      });
      if (firstAddedIdx !== null) {
        setSelectedIndex(firstAddedIdx);
      }
    }

    const messages: string[] = [];
    if (addedPhotos.length > 0) {
      messages.push(
        `${addedPhotos.length} ${
          addedPhotos.length === 1 ? 'foto adicionada' : 'fotos adicionadas'
        }.`,
      );
    }
    if (leftOutCount > 0) {
      messages.push(
        `${leftOutCount} ${
          leftOutCount === 1 ? 'foto ficou' : 'fotos ficaram'
        } de fora por falta de espaços livres.`,
      );
    }
    if (invalidCount > 0) {
      messages.push(
        `${invalidCount} ${
          invalidCount === 1 ? 'arquivo ignorado' : 'arquivos ignorados'
        } (use JPG, PNG ou WebP).`,
      );
    }

    if (messages.length > 0) {
      setNotice({
        type: leftOutCount > 0 || invalidCount > 0 ? 'warning' : 'success',
        text: messages.join(' '),
      });
    }
  };

  const handleAssignToSlot = async (targetIndex: number, fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const validFiles = files.filter(isAcceptedImageFile);
    const invalidCount = files.length - validFiles.length;

    if (validFiles.length === 0) {
      setNotice({
        type: 'warning',
        text: 'Formato não suportado. Selecione fotos em JPG, PNG ou WebP.',
      });
      return;
    }

    try {
      const primaryPhoto = await loadSlotPhotoFromFile(validFiles[0], {
        stripEnabled: stripEnabledDefault,
        stripText: defaultStripText,
      });
      const extraFiles = validFiles.slice(1);

      const extraLoaded = (
        await Promise.all(
          extraFiles.map(async (f) => {
            try {
              return await loadSlotPhotoFromFile(f, {
                stripEnabled: stripEnabledDefault,
                stripText: defaultStripText,
              });
            } catch {
              return null;
            }
          }),
        )
      ).filter((p): p is SlotPhoto => p !== null);

      let extraOverflow = 0;

      setSlots((prev) => {
        const next = [...prev];
        const previousTarget = next[targetIndex];
        if (previousTarget) {
          URL.revokeObjectURL(previousTarget.objectUrl);
        }
        next[targetIndex] = primaryPhoto;

        let extraCursor = 0;
        for (let i = 0; i < TOTAL_SLOTS && extraCursor < extraLoaded.length; i += 1) {
          if (!next[i]) {
            next[i] = extraLoaded[extraCursor];
            extraCursor += 1;
          }
        }
        extraOverflow = extraLoaded.length - extraCursor;
        for (let j = extraCursor; j < extraLoaded.length; j += 1) {
          URL.revokeObjectURL(extraLoaded[j].objectUrl);
        }
        return next;
      });

      setSelectedIndex(targetIndex);
      setSwapSourceIndex(null);

      if (extraOverflow > 0 || invalidCount > 0) {
        const parts: string[] = [];
        if (extraOverflow > 0) {
          parts.push(
            `${extraOverflow} ${
              extraOverflow === 1 ? 'foto ficou' : 'fotos ficaram'
            } de fora por falta de espaços livres.`,
          );
        }
        if (invalidCount > 0) {
          parts.push(`${invalidCount} arquivo(s) ignorado(s) por formato inválido.`);
        }
        setNotice({ type: 'warning', text: parts.join(' ') });
      } else {
        setNotice(null);
      }
    } catch (err) {
      setNotice({
        type: 'warning',
        text: err instanceof Error ? err.message : 'Erro ao carregar imagem.',
      });
    }
  };

  const openSingleSlotPicker = (index: number) => {
    pendingTargetSlotRef.current = index;
    if (singleInputRef.current) {
      singleInputRef.current.value = '';
      singleInputRef.current.click();
    }
  };

  const handleSelectSlot = (index: number) => {
    if (swapSourceIndex !== null) {
      if (swapSourceIndex === index) {
        setSwapSourceIndex(null);
        return;
      }
      const source = swapSourceIndex;
      setSlots((prev) => {
        const next = [...prev];
        const temp = next[source];
        next[source] = next[index];
        next[index] = temp;
        return next;
      });
      setSwapSourceIndex(null);
      setSelectedIndex(index);
      setNotice({
        type: 'success',
        text: `Posição trocada entre molde #${source + 1} e molde #${index + 1}.`,
      });
      return;
    }

    setSelectedIndex(index);
  };

  const handleChangeTransform = (index: number, rawTransform: CropTransform) => {
    setSlots((prev) => {
      const photo = prev[index];
      if (!photo) return prev;
      const clamped = clampContainTransform(
        photo.naturalWidth,
        photo.naturalHeight,
        GUIDE_SIZE_MM,
        GUIDE_SIZE_MM,
        rawTransform,
      );
      const next = [...prev];
      next[index] = {
        ...photo,
        transform: clamped,
      };
      return next;
    });
  };

  const handleResetTransform = (index: number) => {
    handleChangeTransform(index, { ...DEFAULT_CROP_TRANSFORM });
  };

  const handleToggleGlobalStrip = (enabled: boolean) => {
    setStripEnabledDefault(enabled);
    setSlots((prev) =>
      prev.map((item) => {
        if (!item) return null;
        return {
          ...item,
          stripEnabled: enabled,
          stripText:
            enabled && !(item.stripText ?? '').trim()
              ? defaultStripText
              : item.stripText ?? '',
        };
      }),
    );
  };

  const handleChangeDefaultStripText = (nextText: string) => {
    const previousText = defaultStripText;
    setDefaultStripText(nextText);
    setSlots((prev) =>
      prev.map((item) => {
        if (!item || !item.stripEnabled) return item;
        const current = item.stripText ?? '';
        if (current === '' || current === previousText) {
          return { ...item, stripText: nextText };
        }
        return item;
      }),
    );
  };

  const handleApplyStripToAll = () => {
    setStripEnabledDefault(true);
    setSlots((prev) =>
      prev.map((item) =>
        item ? { ...item, stripEnabled: true, stripText: defaultStripText } : null,
      ),
    );
    setNotice({
      type: 'success',
      text: 'Tarja inferior aplicada a todos os moldes preenchidos.',
    });
  };

  const handleClearStripAll = () => {
    setStripEnabledDefault(false);
    setSlots((prev) =>
      prev.map((item) =>
        item ? { ...item, stripEnabled: false, stripText: '' } : null,
      ),
    );
    setNotice({
      type: 'info',
      text: 'Tarja inferior removida de todos os moldes.',
    });
  };

  const handleChangeSlotStrip = (
    index: number,
    patch: { stripEnabled?: boolean; stripText?: string },
  ) => {
    setSlots((prev) => {
      const photo = prev[index];
      if (!photo) return prev;
      const nextEnabled =
        patch.stripEnabled !== undefined ? patch.stripEnabled : Boolean(photo.stripEnabled);
      const nextText =
        patch.stripText !== undefined
          ? patch.stripText
          : nextEnabled && !(photo.stripText ?? '').trim()
            ? defaultStripText
            : photo.stripText ?? '';
      const next = [...prev];
      next[index] = {
        ...photo,
        stripEnabled: nextEnabled,
        stripText: nextText,
      };
      return next;
    });
  };

  const handleDuplicatePhoto = (index: number) => {
    const sourcePhoto = slots[index];
    if (!sourcePhoto) return;
    const emptyIdx = slots.findIndex((item) => item === null);
    if (emptyIdx === -1) {
      setNotice({
        type: 'warning',
        text: 'Não há espaços vazios disponíveis para duplicar esta foto.',
      });
      return;
    }
    const copy = cloneSlotPhoto(sourcePhoto);
    setSlots((prev) => {
      const next = [...prev];
      next[emptyIdx] = copy;
      return next;
    });
    setSelectedIndex(emptyIdx);
    setSwapSourceIndex(null);
    setNotice({
      type: 'success',
      text: `Foto do molde #${index + 1} duplicada para o molde #${emptyIdx + 1}.`,
    });
  };

  const handleToggleSwap = (index: number) => {
    if (swapSourceIndex === index) {
      setSwapSourceIndex(null);
      return;
    }
    setSwapSourceIndex(index);
    setNotice({
      type: 'info',
      text: `Selecione outro molde na folha para trocar com o molde #${index + 1}.`,
    });
  };

  const handleRemovePhoto = (index: number) => {
    setSlots((prev) => {
      const current = prev[index];
      if (current) {
        URL.revokeObjectURL(current.objectUrl);
      }
      const next = [...prev];
      next[index] = null;
      return next;
    });
    if (selectedIndex === index) {
      setSelectedIndex(null);
    }
    if (swapSourceIndex === index) {
      setSwapSourceIndex(null);
    }
  };

  const handleClearAll = () => {
    setSlots((prev) => {
      for (const item of prev) {
        if (item) URL.revokeObjectURL(item.objectUrl);
      }
      return Array.from({ length: TOTAL_SLOTS }, () => null);
    });
    setSelectedIndex(null);
    setSwapSourceIndex(null);
    setNotice({ type: 'info', text: 'Folha limpa. Todos os 12 moldes estão vazios.' });
  };

  const handlePrint = () => {
    setSwapSourceIndex(null);
    window.print();
  };

  const handleDownloadPdf = async () => {
    setIsExportingPdf(true);
    setSwapSourceIndex(null);
    try {
      await downloadSheetPdf(slots, { showCutOutline });
      setNotice({
        type: 'success',
        text: 'PDF A4 gerado com sucesso no seu navegador.',
      });
    } catch (err) {
      setNotice({
        type: 'warning',
        text:
          err instanceof Error
            ? err.message
            : 'Não foi possível gerar o PDF A4.',
      });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleLoginSuccess = (session: AuthSession, backend: DatabaseBackend) => {
    setCurrentSession(session);
    setQuoteStorageMode(backend);
    setActiveTab('producao');
    setProductionSubTab('moldes');
    setProductionMenuOpen(false);
  };

  const handleLogout = () => {
    clearAuthSession();
    setSwapSourceIndex(null);
    setCurrentSession(null);
    setActiveTab('producao');
    setProductionSubTab('moldes');
    setProductionMenuOpen(false);
  };

  const applyUpdatedSelfSession = (updatedUser?: UserAccount) => {
    if (updatedUser && currentSession && updatedUser.id === currentSession.userId) {
      if (!updatedUser.active) {
        handleLogout();
        return;
      }
      const nextSession = createSessionFromUser(updatedUser);
      setCurrentSession(nextSession);
      saveAuthSession(nextSession);
      if (nextSession.role !== 'admin' && activeTab === 'admin') {
        setActiveTab('producao');
        setProductionSubTab('moldes');
      }
    }
  };

  const handleCreateUser = async (
    input: CreateUserInput,
  ): Promise<UserMutationResult> => {
    try {
      const res = await createUserOnServer(input);
      setUsers(res.users);
      saveUsers(res.users);
      setQuoteStorageMode(res.backend);
      return { ok: true, users: res.users, user: res.user };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleLogout();
        }
        return { ok: false, error: err.message };
      }
      const localRes = createUserAccount(users, input);
      if (localRes.ok) {
        setUsers(localRes.users);
        saveUsers(localRes.users);
        setQuoteStorageMode('local');
      }
      return localRes;
    }
  };

  const handleUpdateUser = async (
    id: string,
    patch: UpdateUserPatch,
  ): Promise<UserMutationResult> => {
    try {
      const res = await updateUserOnServer(id, patch);
      setUsers(res.users);
      saveUsers(res.users);
      setQuoteStorageMode(res.backend);
      applyUpdatedSelfSession(res.user);
      return { ok: true, users: res.users, user: res.user };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleLogout();
        }
        return { ok: false, error: err.message };
      }
      const localRes = updateUserAccount(users, id, patch);
      if (localRes.ok) {
        setUsers(localRes.users);
        saveUsers(localRes.users);
        setQuoteStorageMode('local');
        applyUpdatedSelfSession(localRes.user);
      }
      return localRes;
    }
  };

  const handleDeleteUser = async (id: string): Promise<UserMutationResult> => {
    try {
      const res = await deleteUserOnServer(id);
      setUsers(res.users);
      saveUsers(res.users);
      setQuoteStorageMode(res.backend);
      return { ok: true, users: res.users };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleLogout();
        }
        return { ok: false, error: err.message };
      }
      const localRes = deleteUserAccount(users, id, currentSession?.userId);
      if (localRes.ok) {
        setUsers(localRes.users);
        saveUsers(localRes.users);
        setQuoteStorageMode('local');
      }
      return localRes;
    }
  };

  const handleUpdateResetStatus = async (
    id: string,
    status: 'pendente' | 'atendida',
  ): Promise<void> => {
    try {
      const res = await updateResetRequestStatusOnServer(id, status);
      setResetRequests(res.requests);
      saveResetRequests(res.requests);
      setQuoteStorageMode(res.backend);
    } catch {
      const next = resetRequests.map((req) =>
        req.id === id ? { ...req, status } : req,
      );
      setResetRequests(next);
      saveResetRequests(next);
    }
  };

  const handleDeleteResetRequest = async (id: string): Promise<void> => {
    try {
      const res = await deleteResetRequestOnServer(id);
      setResetRequests(res.requests);
      saveResetRequests(res.requests);
      setQuoteStorageMode(res.backend);
    } catch {
      const next = resetRequests.filter((req) => req.id !== id);
      setResetRequests(next);
      saveResetRequests(next);
    }
  };

  const handleCreateResetRequest = (request: PasswordResetRequest) => {
    setResetRequests((prev) => {
      const next = [request, ...prev];
      saveResetRequests(next);
      return next;
    });
  };

  const quotesRef = useRef(quotes);
  quotesRef.current = quotes;
  const productsRef = useRef(products);
  productsRef.current = products;
  const clientsRef = useRef(clients);
  clientsRef.current = clients;
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const financialEntriesRef = useRef(financialEntries);
  financialEntriesRef.current = financialEntries;

  const refreshCatalog = async () => {
    setIsSyncingCatalog(true);
    try {
      const [productsRes, clientsRes] = await Promise.all([
        fetchProducts(),
        fetchClients(),
      ]);
      setProducts(productsRes.products);
      saveProducts(productsRes.products);
      setClients(clientsRes.clients);
      saveClients(clientsRes.clients);
      setQuoteStorageMode(productsRes.backend);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      setQuoteStorageMode('local');
    } finally {
      setIsSyncingCatalog(false);
    }
  };

  const refreshOrdersAndFinance = async () => {
    setIsSyncingFinance(true);
    try {
      const [ordersRes, financeRes] = await Promise.all([
        fetchOrders(),
        fetchFinancialEntries(),
      ]);
      setOrders(ordersRes.orders);
      saveOrders(ordersRes.orders);
      setFinancialEntries(financeRes.entries);
      saveFinancialEntries(financeRes.entries);
      setQuoteStorageMode(ordersRes.backend);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      setQuoteStorageMode('local');
    } finally {
      setIsSyncingFinance(false);
    }
  };

  const refreshQuotesFromServer = async (syncLocalFirst = false) => {
    setIsSyncingQuotes(true);
    try {
      const localItems = quotesRef.current;
      const result =
        syncLocalFirst && localItems.length > 0
          ? await syncLocalQuotesToServer(localItems)
          : await fetchSharedQuotes();
      setQuotes(result.quotes);
      saveQuotes(result.quotes);
      setQuoteStorageMode(result.backend);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      setQuoteStorageMode('local');
    } finally {
      setIsSyncingQuotes(false);
    }
  };

  // Load public custom logo on startup
  useEffect(() => {
    void (async () => {
      try {
        const res = await fetchLogoFromServer();
        setCustomLogoDataUrl(res.logoDataUrl);
        saveCustomLogo(res.logoDataUrl);
      } catch {
        // Keep local logo fallback
      }
    })();
  }, []);

  // Load authenticated data (quotes, catalog, orders, finance, admin users & reset requests) from database
  useEffect(() => {
    if (!currentSession) return;
    void refreshQuotesFromServer(true);
    void refreshOrdersAndFinance();
    void refreshCatalog();

    if (currentSession.role === 'admin') {
      void (async () => {
        try {
          const [usersRes, resetsRes] = await Promise.all([
            fetchUsersFromServer(),
            fetchResetRequestsFromServer(),
          ]);
          setUsers(usersRes.users);
          saveUsers(usersRes.users);
          setResetRequests(resetsRes.requests);
          saveResetRequests(resetsRes.requests);
          setQuoteStorageMode(usersRes.backend);
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            handleLogout();
          }
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSession?.userId, currentSession?.role]);

  const handleReserveQuoteNumber = async (): Promise<string | null> => {
    try {
      const res = await reserveSharedQuoteNumber();
      setQuoteStorageMode(res.backend);
      return res.number;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return null;
      }
      setQuoteStorageMode('local');
      return null;
    }
  };

  const handleSaveQuote = async (
    quote: Quote,
    isExisting: boolean,
  ): Promise<{ ok: true; quote: Quote } | { ok: false; error: string }> => {
    try {
      const res = await saveSharedQuote(quote, isExisting);
      setQuotes(res.quotes);
      saveQuotes(res.quotes);
      setQuoteStorageMode(res.backend);
      return { ok: true, quote: res.quote };
    } catch (err) {
      if (err instanceof QuoteConflictError) {
        return { ok: false, error: err.message };
      }
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleLogout();
        }
        return { ok: false, error: err.message };
      }
      // Graceful offline fallback: enforce uniqueness against known local quotes
      const duplicate = quotesRef.current.find(
        (q) =>
          q.id !== quote.id &&
          q.number.trim().toLowerCase() === quote.number.trim().toLowerCase(),
      );
      if (duplicate) {
        return {
          ok: false,
          error: `O número de orçamento #${quote.number} já está em uso neste navegador.`,
        };
      }
      const next = isExisting
        ? quotesRef.current.map((q) => (q.id === quote.id ? quote : q))
        : [quote, ...quotesRef.current];
      setQuotes(next);
      saveQuotes(next);
      setQuoteStorageMode('local');
      return { ok: true, quote };
    }
  };

  const handleDeleteQuote = async (quoteId: string): Promise<void> => {
    try {
      const res = await deleteSharedQuote(quoteId);
      setQuotes(res.quotes);
      saveQuotes(res.quotes);
      setQuoteStorageMode(res.backend);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      const next = quotesRef.current.filter((q) => q.id !== quoteId);
      setQuotes(next);
      saveQuotes(next);
      setQuoteStorageMode('local');
    }
  };

  const handleChangeCustomLogo = (nextLogo: string | null) => {
    setCustomLogoDataUrl(nextLogo);
    saveCustomLogo(nextLogo);
    void saveLogoOnServer(nextLogo).catch(() => {
      // Keep local update even if offline
    });
  };

  const handleAcceptQuote = async (
    quote: Quote,
    input: AcceptQuoteInput,
  ): Promise<{ ok: true; order: Order } | { ok: false; error: string }> => {
    try {
      const res = await acceptQuoteOnServer(quote.id, input);
      setQuotes(res.quotes);
      saveQuotes(res.quotes);
      setOrders(res.orders);
      saveOrders(res.orders);
      setFinancialEntries(res.entries);
      saveFinancialEntries(res.entries);
      setQuoteStorageMode(res.backend);
      return { ok: true, order: res.order };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleLogout();
        }
        return { ok: false, error: err.message };
      }
      const localRes = acceptQuoteLocally(
        quote,
        input,
        ordersRef.current,
        financialEntriesRef.current,
        quotesRef.current,
      );
      if (!localRes.ok) {
        return localRes;
      }
      setQuotes(localRes.quotes);
      saveQuotes(localRes.quotes);
      setOrders(localRes.orders);
      saveOrders(localRes.orders);
      setFinancialEntries(localRes.entries);
      saveFinancialEntries(localRes.entries);
      setQuoteStorageMode('local');
      return { ok: true, order: localRes.order };
    }
  };

  const handleUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
  ): Promise<{ ok: true; order: Order } | { ok: false; error: string }> => {
    try {
      const res = await updateOrderStatusOnServer(orderId, status);
      setOrders(res.orders);
      saveOrders(res.orders);
      setQuoteStorageMode(res.backend);
      return { ok: true, order: res.order };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) handleLogout();
        return { ok: false, error: err.message };
      }
      const existing = ordersRef.current.find((o) => o.id === orderId);
      if (!existing) return { ok: false, error: 'Pedido não encontrado.' };
      const now = new Date().toISOString();
      const updated: Order = {
        ...existing,
        status,
        finishedAt: status === 'finalizado' ? existing.finishedAt || now : null,
        updatedAt: now,
      };
      const next = ordersRef.current.map((o) => (o.id === orderId ? updated : o));
      setOrders(next);
      saveOrders(next);
      setQuoteStorageMode('local');
      return { ok: true, order: updated };
    }
  };

  const handleFinishOrder = async (
    order: Order,
    input: FinishOrderInput,
  ): Promise<{ ok: true; order: Order } | { ok: false; error: string }> => {
    try {
      const res = await finishOrderOnServer(order.id, input);
      setOrders(res.orders);
      saveOrders(res.orders);
      setQuotes(res.quotes);
      saveQuotes(res.quotes);
      setFinancialEntries(res.entries);
      saveFinancialEntries(res.entries);
      setQuoteStorageMode(res.backend);
      return { ok: true, order: res.order };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) handleLogout();
        return { ok: false, error: err.message };
      }
      const localRes = finishOrderLocally(
        order,
        input,
        ordersRef.current,
        financialEntriesRef.current,
        quotesRef.current,
      );
      if (!localRes.ok) return localRes;
      setOrders(localRes.orders);
      saveOrders(localRes.orders);
      setQuotes(localRes.quotes);
      saveQuotes(localRes.quotes);
      setFinancialEntries(localRes.entries);
      saveFinancialEntries(localRes.entries);
      setQuoteStorageMode('local');
      return { ok: true, order: localRes.order };
    }
  };

  const handleDeleteOrder = async (orderId: string): Promise<void> => {
    try {
      const res = await deleteOrderOnServer(orderId);
      setOrders(res.orders);
      saveOrders(res.orders);
      setFinancialEntries(res.entries);
      saveFinancialEntries(res.entries);
      setQuoteStorageMode(res.backend);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      const nextOrders = ordersRef.current.filter((o) => o.id !== orderId);
      const nextEntries = financialEntriesRef.current.filter(
        (e) => !(e.orderId === orderId && e.kind === 'a_receber' && e.status === 'pendente'),
      );
      setOrders(nextOrders);
      saveOrders(nextOrders);
      setFinancialEntries(nextEntries);
      saveFinancialEntries(nextEntries);
      setQuoteStorageMode('local');
    }
  };

  const handleCreateFinancialEntry = async (
    input: CreateFinancialEntryInput,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const res = await createFinancialEntryOnServer(input);
      setFinancialEntries(res.entries);
      saveFinancialEntries(res.entries);
      setQuoteStorageMode(res.backend);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) handleLogout();
        return { ok: false, error: err.message };
      }
      const now = new Date().toISOString();
      const dueDate = input.dueDate || getTodayIsoDate();
      const status =
        input.kind === 'recebido'
          ? 'pago'
          : input.kind === 'a_receber'
            ? 'pendente'
            : input.status === 'pago'
              ? 'pago'
              : 'pendente';
      const entry: FinancialEntry = {
        id: createQuoteId('fin'),
        kind: input.kind,
        status,
        category: input.category,
        description: input.description,
        counterparty: input.counterparty,
        amount: roundMoney(input.amount),
        dueDate,
        paidAt: status === 'pago' ? input.paidAt || dueDate : null,
        paymentMethod: input.paymentMethod,
        orderId: null,
        quoteId: null,
        quoteNumber: '',
        notes: input.notes || '',
        createdAt: now,
        updatedAt: now,
      };
      const next = [entry, ...financialEntriesRef.current];
      setFinancialEntries(next);
      saveFinancialEntries(next);
      setQuoteStorageMode('local');
      return { ok: true };
    }
  };

  const handleUpdateFinancialEntry = async (
    entryId: string,
    input: Partial<CreateFinancialEntryInput>,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const res = await updateFinancialEntryOnServer(entryId, input);
      setFinancialEntries(res.entries);
      saveFinancialEntries(res.entries);
      setQuoteStorageMode(res.backend);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) handleLogout();
        return { ok: false, error: err.message };
      }
      const now = new Date().toISOString();
      const next = financialEntriesRef.current.map((e) => {
        if (e.id !== entryId) return e;
        const kind = input.kind ?? e.kind;
        const status =
          kind === 'recebido'
            ? 'pago'
            : kind === 'a_receber'
              ? 'pendente'
              : (input.status ?? e.status);
        const dueDate = input.dueDate ?? e.dueDate;
        return {
          ...e,
          kind,
          status,
          category: input.category ?? e.category,
          description: input.description ?? e.description,
          counterparty: input.counterparty ?? e.counterparty,
          amount: input.amount !== undefined ? roundMoney(input.amount) : e.amount,
          dueDate,
          paidAt: status === 'pago' ? input.paidAt || e.paidAt || dueDate : null,
          paymentMethod: input.paymentMethod ?? e.paymentMethod,
          notes: input.notes ?? e.notes,
          updatedAt: now,
        };
      });
      setFinancialEntries(next);
      saveFinancialEntries(next);
      setQuoteStorageMode('local');
      return { ok: true };
    }
  };

  const handleSettleFinancialEntry = async (
    entryId: string,
    payload: SettleFinancialEntryInput,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const res = await settleFinancialEntryOnServer(entryId, payload);
      setFinancialEntries(res.entries);
      saveFinancialEntries(res.entries);
      setOrders(res.orders);
      saveOrders(res.orders);
      setQuoteStorageMode(res.backend);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) handleLogout();
        return { ok: false, error: err.message };
      }
      const localRes = settleFinancialEntryLocally(
        entryId,
        payload,
        financialEntriesRef.current,
        ordersRef.current,
      );
      setFinancialEntries(localRes.entries);
      saveFinancialEntries(localRes.entries);
      setOrders(localRes.orders);
      saveOrders(localRes.orders);
      setQuoteStorageMode('local');
      return { ok: true };
    }
  };

  const handleDeleteFinancialEntry = async (entryId: string): Promise<void> => {
    try {
      const res = await deleteFinancialEntryOnServer(entryId);
      setFinancialEntries(res.entries);
      saveFinancialEntries(res.entries);
      setQuoteStorageMode(res.backend);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      const next = financialEntriesRef.current.filter((e) => e.id !== entryId);
      setFinancialEntries(next);
      saveFinancialEntries(next);
      setQuoteStorageMode('local');
    }
  };

  const handleCreateProduct = async (
    input: CreateProductInput,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const res = await createProductOnServer(input);
      setProducts(res.products);
      saveProducts(res.products);
      setQuoteStorageMode(res.backend);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) handleLogout();
        return { ok: false, error: err.message };
      }
      const now = new Date().toISOString();
      const prod: CatalogProduct = {
        id: createQuoteId('prod'),
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      const next = [...productsRef.current, prod].sort((a, b) =>
        a.name.localeCompare(b.name, 'pt-BR'),
      );
      setProducts(next);
      saveProducts(next);
      setQuoteStorageMode('local');
      return { ok: true };
    }
  };

  const handleUpdateProduct = async (
    productId: string,
    input: Partial<CreateProductInput>,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const res = await updateProductOnServer(productId, input);
      setProducts(res.products);
      saveProducts(res.products);
      setQuoteStorageMode(res.backend);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) handleLogout();
        return { ok: false, error: err.message };
      }
      const now = new Date().toISOString();
      const next = productsRef.current
        .map((p) => (p.id === productId ? { ...p, ...input, updatedAt: now } : p))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      setProducts(next);
      saveProducts(next);
      setQuoteStorageMode('local');
      return { ok: true };
    }
  };

  const handleDeleteProduct = async (productId: string): Promise<void> => {
    try {
      const res = await deleteProductOnServer(productId);
      setProducts(res.products);
      saveProducts(res.products);
      setQuoteStorageMode(res.backend);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      const next = productsRef.current.filter((p) => p.id !== productId);
      setProducts(next);
      saveProducts(next);
      setQuoteStorageMode('local');
    }
  };

  const handleCreateClient = async (
    input: CreateClientInput,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const res = await createClientOnServer(input);
      setClients(res.clients);
      saveClients(res.clients);
      setQuoteStorageMode(res.backend);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) handleLogout();
        return { ok: false, error: err.message };
      }
      const now = new Date().toISOString();
      const cli: ClientRecord = {
        id: createQuoteId('cli'),
        ...input,
        createdAt: now,
        updatedAt: now,
      };
      const next = [...clientsRef.current, cli].sort((a, b) =>
        a.name.localeCompare(b.name, 'pt-BR'),
      );
      setClients(next);
      saveClients(next);
      setQuoteStorageMode('local');
      return { ok: true };
    }
  };

  const handleUpdateClient = async (
    clientId: string,
    input: Partial<CreateClientInput>,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      const res = await updateClientOnServer(clientId, input);
      setClients(res.clients);
      saveClients(res.clients);
      setQuoteStorageMode(res.backend);
      return { ok: true };
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) handleLogout();
        return { ok: false, error: err.message };
      }
      const now = new Date().toISOString();
      const next = clientsRef.current
        .map((c) => (c.id === clientId ? { ...c, ...input, updatedAt: now } : c))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      setClients(next);
      saveClients(next);
      setQuoteStorageMode('local');
      return { ok: true };
    }
  };

  const handleDeleteClient = async (clientId: string): Promise<void> => {
    try {
      const res = await deleteClientOnServer(clientId);
      setClients(res.clients);
      saveClients(res.clients);
      setQuoteStorageMode(res.backend);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleLogout();
        return;
      }
      const next = clientsRef.current.filter((c) => c.id !== clientId);
      setClients(next);
      saveClients(next);
      setQuoteStorageMode('local');
    }
  };

  const pendingQuotesCount = quotes.filter((q) => q.status === 'pendente').length;
  const activeOrdersCount = orders.filter(
    (o) => o.status === 'em_producao' || o.status === 'pronto',
  ).length;
  const pendingResetsCount = resetRequests.filter(
    (r) => r.status === 'pendente',
  ).length;

  if (!currentSession) {
    return (
      <LoginPage
        users={users}
        onLoginSuccess={handleLoginSuccess}
        onCreateResetRequest={handleCreateResetRequest}
      />
    );
  }

  const selectedPhoto = selectedIndex !== null ? slots[selectedIndex] : null;

  return (
    <>
      <div className="screen-only min-h-screen bg-[#faf7f4] text-[#3a2e2b]">
        {/* Hidden file inputs */}
        <input
          ref={multiInputRef}
          type="file"
          accept={ACCEPTED_INPUT}
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              void handleMultiFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />
        <input
          ref={singleInputRef}
          type="file"
          accept={ACCEPTED_INPUT}
          className="hidden"
          onChange={(e) => {
            const targetIdx = pendingTargetSlotRef.current;
            if (targetIdx !== null && e.target.files && e.target.files.length > 0) {
              void handleAssignToSlot(targetIdx, e.target.files);
            }
            pendingTargetSlotRef.current = null;
            e.target.value = '';
          }}
        />

        {/* Header */}
        <header className="relative z-30 border-b border-[#ebe0d7] bg-white/90 backdrop-blur-sm">
          <div className="mx-auto max-w-6xl space-y-3 px-4 py-4 sm:px-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1">
                <FluireLogo
                  customLogoDataUrl={customLogoDataUrl}
                  size="sm"
                  subtitle={
                    activeTab === 'producao'
                      ? productionSubTab === 'fotinhas-retro'
                        ? 'PRODUÇÃO · FOTINHAS RETRÔ & CALENDÁRIOS'
                        : `PRODUÇÃO · MOLDES A4 (${PAGE_WIDTH_MM} × ${PAGE_HEIGHT_MM} MM · ${SLOT_WIDTH_MM.toFixed(1).replace('.', ',')} × ${SLOT_HEIGHT_MM.toFixed(1).replace('.', ',')} MM)`
                      : activeTab === 'cadastros'
                        ? cadastrosSubTab === 'clientes'
                          ? 'CADASTROS · CLIENTES'
                          : 'CADASTROS · PRODUTOS E SERVIÇOS'
                        : activeTab === 'orcamentos'
                          ? 'ORÇAMENTOS PERSONALIZADOS'
                          : activeTab === 'pedidos'
                            ? 'PEDIDOS E PRODUÇÃO'
                            : activeTab === 'financeiro'
                              ? 'CONTROLE FINANCEIRO · RECEBIDOS, A RECEBER E A PAGAR'
                              : 'PAINEL ADMINISTRATIVO'
                  }
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <nav
                  aria-label="Menu principal"
                  className="inline-flex flex-wrap items-center gap-1 rounded-2xl border border-[#ebe0d7] bg-[#faf7f4] p-1"
                >
                  <div ref={productionMenuRef} className="relative">
                    <button
                      type="button"
                      aria-expanded={productionMenuOpen}
                      aria-haspopup="menu"
                      onClick={() => {
                        setProductionMenuOpen((prev) => !prev);
                        setCadastrosMenuOpen(false);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                        activeTab === 'producao'
                          ? 'bg-white text-[#b86b77] shadow-2xs ring-1 ring-[#ebe0d7]'
                          : 'text-[#7c6660] hover:text-[#3a2e2b]'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Produção
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          productionMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {productionMenuOpen && (
                      <div
                        role="menu"
                        aria-label="Submenu de Produção"
                        className="absolute left-0 top-full z-40 mt-2 w-60 rounded-2xl border border-[#ebe0d7] bg-white p-1.5 shadow-[0_14px_32px_rgba(74,52,46,0.12)]"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveTab('producao');
                            setProductionSubTab('moldes');
                            setProductionMenuOpen(false);
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
                            activeTab === 'producao' && productionSubTab === 'moldes'
                              ? 'bg-[#fbf0ee] text-[#a55966]'
                              : 'text-[#4f3e39] hover:bg-[#faf7f4]'
                          }`}
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#b86b77] ring-1 ring-[#eed8d4]">
                            <LayoutGrid className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="block text-xs font-semibold">
                              Moldes
                            </span>
                            <span className="block text-[10px] text-[#8f756d]">
                              Foto-Ímã · {SLOT_WIDTH_MM.toFixed(1).replace('.', ',')} ×{' '}
                              {SLOT_HEIGHT_MM.toFixed(1).replace('.', ',')} mm
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveTab('producao');
                            setProductionSubTab('fotinhas-retro');
                            setProductionMenuOpen(false);
                          }}
                          className={`mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
                            activeTab === 'producao' &&
                            productionSubTab === 'fotinhas-retro'
                              ? 'bg-[#fbf0ee] text-[#a55966]'
                              : 'text-[#4f3e39] hover:bg-[#faf7f4]'
                          }`}
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#7e9a8b] ring-1 ring-[#d6e4dc]">
                            <Camera className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="block text-xs font-semibold">
                              Fotinhas Retrô
                            </span>
                            <span className="block text-[10px] text-[#8f756d]">
                              Polaroid · Calendários · 9 formatos
                            </span>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                  <div ref={cadastrosMenuRef} className="relative">
                    <button
                      type="button"
                      aria-expanded={cadastrosMenuOpen}
                      aria-haspopup="menu"
                      onClick={() => {
                        setCadastrosMenuOpen((prev) => !prev);
                        setProductionMenuOpen(false);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                        activeTab === 'cadastros'
                          ? 'bg-white text-[#b86b77] shadow-2xs ring-1 ring-[#ebe0d7]'
                          : 'text-[#7c6660] hover:text-[#3a2e2b]'
                      }`}
                    >
                      <Tag className="h-3.5 w-3.5" />
                      Cadastros
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${
                          cadastrosMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {cadastrosMenuOpen && (
                      <div
                        role="menu"
                        aria-label="Submenu de Cadastros"
                        className="absolute left-0 top-full z-40 mt-2 w-60 rounded-2xl border border-[#ebe0d7] bg-white p-1.5 shadow-[0_14px_32px_rgba(74,52,46,0.12)]"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveTab('cadastros');
                            setCadastrosSubTab('produtos');
                            setCadastrosMenuOpen(false);
                          }}
                          className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
                            activeTab === 'cadastros' && cadastrosSubTab === 'produtos'
                              ? 'bg-[#fbf0ee] text-[#a55966]'
                              : 'text-[#4f3e39] hover:bg-[#faf7f4]'
                          }`}
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#b86b77] ring-1 ring-[#eed8d4]">
                            <Tag className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="block text-xs font-semibold">
                              Produtos e Serviços
                            </span>
                            <span className="block text-[10px] text-[#8f756d]">
                              Catálogo, preços e custos
                            </span>
                          </div>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveTab('cadastros');
                            setCadastrosSubTab('clientes');
                            setCadastrosMenuOpen(false);
                          }}
                          className={`mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition ${
                            activeTab === 'cadastros' && cadastrosSubTab === 'clientes'
                              ? 'bg-[#fbf0ee] text-[#a55966]'
                              : 'text-[#4f3e39] hover:bg-[#faf7f4]'
                          }`}
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#7e9a8b] ring-1 ring-[#d6e4dc]">
                            <Users className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="block text-xs font-semibold">
                              Clientes
                            </span>
                            <span className="block text-[10px] text-[#8f756d]">
                              Agenda, WhatsApp e endereços
                            </span>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('orcamentos');
                      setProductionMenuOpen(false);
                      setCadastrosMenuOpen(false);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      activeTab === 'orcamentos'
                        ? 'bg-white text-[#b86b77] shadow-2xs ring-1 ring-[#ebe0d7]'
                        : 'text-[#7c6660] hover:text-[#3a2e2b]'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Orçamentos
                    {pendingQuotesCount > 0 && (
                      <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#fdf5e8] px-1 text-[10px] font-bold text-[#9c6621] ring-1 ring-[#edd1a4]">
                        {pendingQuotesCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('pedidos');
                      setProductionMenuOpen(false);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      activeTab === 'pedidos'
                        ? 'bg-white text-[#b86b77] shadow-2xs ring-1 ring-[#ebe0d7]'
                        : 'text-[#7c6660] hover:text-[#3a2e2b]'
                    }`}
                  >
                    <Package className="h-3.5 w-3.5" />
                    Pedidos
                    {activeOrdersCount > 0 && (
                      <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#eef4f8] px-1 text-[10px] font-bold text-[#3f6b84] ring-1 ring-[#c8dbe7]">
                        {activeOrdersCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('financeiro');
                      setProductionMenuOpen(false);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                      activeTab === 'financeiro'
                        ? 'bg-white text-[#b86b77] shadow-2xs ring-1 ring-[#ebe0d7]'
                        : 'text-[#7c6660] hover:text-[#3a2e2b]'
                    }`}
                  >
                    <Wallet className="h-3.5 w-3.5" />
                    Financeiro
                  </button>
                  {currentSession.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('admin');
                        setProductionMenuOpen(false);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                        activeTab === 'admin'
                          ? 'bg-white text-[#b86b77] shadow-2xs ring-1 ring-[#ebe0d7]'
                          : 'text-[#7c6660] hover:text-[#3a2e2b]'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Administração
                      {pendingResetsCount > 0 && (
                        <span className="ml-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#fbf0ee] px-1 text-[10px] font-bold text-[#a55966] ring-1 ring-[#e8cfc9]">
                          {pendingResetsCount}
                        </span>
                      )}
                    </button>
                  )}
                </nav>

                <span className="hidden rounded-xl bg-[#faf7f4] px-2.5 py-1.5 text-[11px] font-medium text-[#7c6660] ring-1 ring-[#ebe0d7] sm:inline-flex">
                  @{currentSession.username}
                </span>

                <button
                  type="button"
                  onClick={handleLogout}
                  title="Encerrar sessão"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#e7dbd2] bg-[#fcfaf8] px-3 py-2 text-xs font-medium text-[#7c6660] transition hover:bg-[#f4ece6] hover:text-[#443430]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair
                </button>
              </div>
            </div>

            {activeTab === 'cadastros' && (
              <div className="flex flex-wrap items-center gap-2 border-t border-[#f2e9e2] pt-3">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8f756d]">
                  Cadastros
                </span>
                <span className="text-[#c9b8ae]">/</span>
                <button
                  type="button"
                  onClick={() => setCadastrosSubTab('produtos')}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    cadastrosSubTab === 'produtos'
                      ? 'border-[#e8cfc9] bg-[#fbf0ee] text-[#a55966]'
                      : 'border-[#e6dad0] bg-white text-[#6c554f] hover:bg-[#f5eee8]'
                  }`}
                >
                  <Tag className="h-3.5 w-3.5" />
                  Produtos e Serviços
                </button>
                <button
                  type="button"
                  onClick={() => setCadastrosSubTab('clientes')}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    cadastrosSubTab === 'clientes'
                      ? 'border-[#e8cfc9] bg-[#fbf0ee] text-[#a55966]'
                      : 'border-[#e6dad0] bg-white text-[#6c554f] hover:bg-[#f5eee8]'
                  }`}
                >
                  <Users className="h-3.5 w-3.5" />
                  Clientes
                </button>
              </div>
            )}

            {activeTab === 'producao' && (
              <div className="space-y-3 border-t border-[#f2e9e2] pt-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8f756d]">
                    Produção
                  </span>
                  <span className="text-[#c9b8ae]">/</span>
                  <button
                    type="button"
                    onClick={() => setProductionSubTab('moldes')}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      productionSubTab === 'moldes'
                        ? 'border-[#e8cfc9] bg-[#fbf0ee] text-[#a55966]'
                        : 'border-[#e6dad0] bg-white text-[#6c554f] hover:bg-[#f5eee8]'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    Moldes
                  </button>
                  <button
                    type="button"
                    onClick={() => setProductionSubTab('fotinhas-retro')}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      productionSubTab === 'fotinhas-retro'
                        ? 'border-[#e8cfc9] bg-[#fbf0ee] text-[#a55966]'
                        : 'border-[#e6dad0] bg-white text-[#6c554f] hover:bg-[#f5eee8]'
                    }`}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Fotinhas Retrô
                  </button>
                </div>

                {productionSubTab === 'moldes' && (
                  <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                    <button
                      type="button"
                      onClick={() => multiInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#b86b77] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#a35a66]"
                    >
                      <Upload className="h-4 w-4" />
                      Carregar várias fotos
                    </button>

                    <button
                      type="button"
                      onClick={handlePrint}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#d9cac0] bg-white px-4 py-2.5 text-xs font-semibold text-[#443430] shadow-2xs transition hover:bg-[#f7f1ec]"
                    >
                      <Printer className="h-4 w-4 text-[#7e9a8b]" />
                      Imprimir A4
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDownloadPdf()}
                      disabled={isExportingPdf}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#7e9a8b] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#6d8879] disabled:opacity-60"
                    >
                      <Download className="h-4 w-4" />
                      {isExportingPdf ? 'Gerando PDF...' : 'Baixar PDF A4'}
                    </button>

                    <p className="max-w-md rounded-xl border border-[#efe4dc] bg-[#fcf8f5] px-3 py-1.5 text-[11px] leading-snug text-[#6c554f]">
                      Selecione papel A4, tamanho real (100%) e desative cabeçalhos e rodapés. Desmarque ‘Ajustar à página’.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Main Workspace */}
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          {activeTab === 'admin' && currentSession.role === 'admin' ? (
            <AdminPanel
              users={users}
              currentSession={currentSession}
              resetRequests={resetRequests}
              storageMode={quoteStorageMode}
              onCreateUser={handleCreateUser}
              onUpdateUser={handleUpdateUser}
              onDeleteUser={handleDeleteUser}
              onUpdateResetStatus={handleUpdateResetStatus}
              onDeleteResetRequest={handleDeleteResetRequest}
            />
          ) : activeTab === 'cadastros' ? (
            cadastrosSubTab === 'clientes' ? (
              <ClientsSection
                clients={clients}
                storageMode={quoteStorageMode}
                isSyncing={isSyncingCatalog}
                onRefresh={refreshCatalog}
                onCreateClient={handleCreateClient}
                onUpdateClient={handleUpdateClient}
                onDeleteClient={handleDeleteClient}
              />
            ) : (
              <ProductsSection
                products={products}
                storageMode={quoteStorageMode}
                isSyncing={isSyncingCatalog}
                onRefresh={refreshCatalog}
                onCreateProduct={handleCreateProduct}
                onUpdateProduct={handleUpdateProduct}
                onDeleteProduct={handleDeleteProduct}
              />
            )
          ) : activeTab === 'orcamentos' ? (
            <QuotesSection
              quotes={quotes}
              orders={orders}
              clients={clients}
              products={products}
              customLogoDataUrl={customLogoDataUrl}
              storageMode={quoteStorageMode}
              isSyncing={isSyncingQuotes}
              onRefreshQuotes={() => refreshQuotesFromServer(false)}
              onReserveNumber={handleReserveQuoteNumber}
              onSaveQuote={handleSaveQuote}
              onAcceptQuote={handleAcceptQuote}
              onDeleteQuote={handleDeleteQuote}
              onChangeCustomLogo={handleChangeCustomLogo}
              onActivePrintQuoteChange={setActivePrintQuote}
              onNavigateToOrders={() => setActiveTab('pedidos')}
            />
          ) : activeTab === 'pedidos' ? (
            <OrdersSection
              orders={orders}
              storageMode={quoteStorageMode}
              isSyncing={isSyncingFinance}
              onRefresh={refreshOrdersAndFinance}
              onUpdateStatus={handleUpdateOrderStatus}
              onFinishOrder={handleFinishOrder}
              onDeleteOrder={handleDeleteOrder}
              onNavigateToFinance={() => setActiveTab('financeiro')}
            />
          ) : activeTab === 'financeiro' ? (
            <FinanceSection
              entries={financialEntries}
              storageMode={quoteStorageMode}
              isSyncing={isSyncingFinance}
              onRefresh={refreshOrdersAndFinance}
              onCreateEntry={handleCreateFinancialEntry}
              onUpdateEntry={handleUpdateFinancialEntry}
              onSettleEntry={handleSettleFinancialEntry}
              onDeleteEntry={handleDeleteFinancialEntry}
            />
          ) : productionSubTab === 'fotinhas-retro' ? (
            <RetroPhotosSection
              photos={retroPhotos}
              showCutGuide={retroShowCutGuide}
              onChangePhotos={setRetroPhotos}
              onChangeShowCutGuide={setRetroShowCutGuide}
            />
          ) : (
            <>
              {notice && (
            <div
              role="status"
              className={`mb-5 flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium ${
                notice.type === 'warning'
                  ? 'border-[#ebd0c7] bg-[#fdf3f0] text-[#94473e]'
                  : notice.type === 'success'
                    ? 'border-[#d2e2d8] bg-[#f2f8f4] text-[#3d644f]'
                    : 'border-[#e7dbd2] bg-white text-[#5d4a44]'
              }`}
            >
              <div className="flex items-center gap-2">
                {notice.type === 'warning' ? (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                )}
                <span>{notice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="shrink-0 text-[11px] underline opacity-75 hover:opacity-100"
              >
                Fechar
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
            {/* A4 Sheet Preview Column */}
            <section aria-label="Prévia da folha A4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#5a4540] shadow-2xs ring-1 ring-[#ebe0d7]">
                    {filledCount} de {TOTAL_SLOTS} moldes preenchidos
                  </span>
                  {swapSourceIndex !== null && (
                    <span className="inline-flex items-center rounded-full bg-[#fdf5e8] px-3 py-1 text-xs font-semibold text-[#9c6621] ring-1 ring-[#e6c289]">
                      Modo troca ativo: clique no destino
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[#8a726b]">
                  Grade centralizada: {GRID_WIDTH_MM.toFixed(1).replace('.', ',')} ×{' '}
                  {GRID_HEIGHT_MM.toFixed(1).replace('.', ',')} mm · Espaçamento 5 mm
                </span>
              </div>

              <SheetPreview
                slots={slots}
                selectedIndex={selectedIndex}
                swapSourceIndex={swapSourceIndex}
                showGuide5x5={showGuide5x5}
                showCutOutline={showCutOutline}
                onSelectSlot={handleSelectSlot}
                onEmptySlotClick={openSingleSlotPicker}
                onDropFiles={(idx, files) => void handleAssignToSlot(idx, files)}
                onChangeTransform={handleChangeTransform}
              />
            </section>

            {/* Controls Sidebar */}
            <aside className="space-y-4">
              {/* Sheet Visual Toggles */}
              <section className="rounded-2xl border border-[#ebe0d7] bg-white p-5 shadow-xs">
                <h2 className="text-sm font-semibold text-[#3a2e2b]">
                  Opções da folha e visualização
                </h2>

                <div className="mt-3 space-y-3">
                  <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[#f2e9e2] bg-[#fcfaf8] p-3 transition hover:bg-[#f7f1ec]">
                    <div className="flex items-start gap-2.5">
                      <SquareDashed className="mt-0.5 h-4 w-4 shrink-0 text-[#b86b77]" />
                      <div>
                        <span className="block text-xs font-semibold text-[#42332f]">
                          Mostrar guia de 5 × 5 cm
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-[#7c6660]">
                          A foto principal aparece por completo na área 5 × 5 cm e é
                          duplicada como fundo no restante do molde.
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={showGuide5x5}
                      onChange={(e) => setShowGuide5x5(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#b86b77]"
                    />
                  </label>

                  <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[#f2e9e2] bg-[#fcfaf8] p-3 transition hover:bg-[#f7f1ec]">
                    <div className="flex items-start gap-2.5">
                      <Scissors className="mt-0.5 h-4 w-4 shrink-0 text-[#7e9a8b]" />
                      <div>
                        <span className="block text-xs font-semibold text-[#42332f]">
                          Contorno de recorte
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-snug text-[#7c6660]">
                          Linha fina por dentro dos limites ({SLOT_WIDTH_MM.toFixed(1).replace('.', ',')} ×{' '}
                          {SLOT_HEIGHT_MM.toFixed(1).replace('.', ',')} mm) na prévia,
                          impressão e PDF.
                        </span>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={showCutOutline}
                      onChange={(e) => setShowCutOutline(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#7e9a8b]"
                    />
                  </label>

                  <div className="space-y-2.5 rounded-xl border border-[#f2e9e2] bg-[#fcfaf8] p-3">
                    <label className="flex cursor-pointer items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Type className="mt-0.5 h-4 w-4 shrink-0 text-[#3a2e2b]" />
                        <div>
                          <span className="block text-xs font-semibold text-[#42332f]">
                            Tarja inferior com texto
                          </span>
                          <span className="mt-0.5 block text-[11px] leading-snug text-[#7c6660]">
                            Faixa branca com fonte preta na parte de baixo, fora da área 5 × 5 cm.
                          </span>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={stripEnabledDefault}
                        onChange={(e) => handleToggleGlobalStrip(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#3a2e2b]"
                      />
                    </label>

                    {stripEnabledDefault && (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          maxLength={BOTTOM_STRIP_MAX_LENGTH}
                          value={defaultStripText}
                          onChange={(e) => handleChangeDefaultStripText(e.target.value)}
                          placeholder="Digite o texto da tarja (ex.: @fluirestore)"
                          aria-label="Texto padrão da tarja inferior"
                          className="w-full rounded-lg border border-[#e4d7ce] bg-white px-2.5 py-1.5 text-xs text-[#3a2e2b] outline-none focus:border-[#3a2e2b]"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={handleApplyStripToAll}
                            disabled={filledCount === 0}
                            className="flex-1 rounded-lg bg-[#3a2e2b] px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#2a201e] disabled:opacity-45"
                          >
                            Aplicar em todos
                          </button>
                          <button
                            type="button"
                            onClick={handleClearStripAll}
                            disabled={filledCount === 0}
                            className="flex-1 rounded-lg border border-[#e4d7ce] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#6c554f] transition hover:bg-[#f4ece6] disabled:opacity-45"
                          >
                            Remover de todos
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {filledCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#eadfd7] bg-[#fcfaf8] px-3 py-2 text-xs font-medium text-[#755e58] transition hover:bg-[#f5ece5]"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    Limpar folha ({filledCount})
                  </button>
                )}
              </section>

              {/* Selected Slot Editor */}
              <SlotEditorPanel
                selectedIndex={selectedIndex}
                photo={selectedPhoto}
                hasEmptySlots={emptyCount > 0}
                isSwapActive={
                  selectedIndex !== null && swapSourceIndex === selectedIndex
                }
                onChangeTransform={handleChangeTransform}
                onChangeStrip={handleChangeSlotStrip}
                onResetTransform={handleResetTransform}
                onReplacePhoto={openSingleSlotPicker}
                onDuplicatePhoto={handleDuplicatePhoto}
                onToggleSwap={handleToggleSwap}
                onRemovePhoto={handleRemovePhoto}
              />

              {/* Privacy & Specifications Card */}
              <section className="rounded-2xl border border-[#ebe0d7] bg-[#fcf8f5] p-4 text-[11px] leading-relaxed text-[#7c6660]">
                <p className="font-semibold text-[#5a4540]">
                  Processamento 100% local
                </p>
                <p className="mt-1">
                  As fotos dos clientes são processadas exclusivamente no seu navegador,
                  sem envio para servidores externos. Formatos aceitos: JPG, PNG e WebP.
                </p>
              </section>
            </aside>
          </div>
            </>
          )}
        </main>
      </div>

      {/* Dedicated clean A4 print sheet (photo magnets OR retro photos OR quote) */}
      {activeTab === 'producao' && productionSubTab === 'moldes' ? (
        <PrintSheet slots={slots} showCutOutline={showCutOutline} />
      ) : activeTab === 'producao' &&
        productionSubTab === 'fotinhas-retro' &&
        retroPhotos.length > 0 ? (
        <RetroPrintSheets
          photos={retroPhotos}
          showCutGuide={retroShowCutGuide}
        />
      ) : activeTab === 'orcamentos' && activePrintQuote ? (
        <QuoteDocument
          quote={activePrintQuote}
          customLogoDataUrl={customLogoDataUrl}
          mode="print"
        />
      ) : null}
    </>
  );
}

export default App;
