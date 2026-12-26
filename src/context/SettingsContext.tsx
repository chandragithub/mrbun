import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { StoreSettings, StoreOffer, Outlet, Product, CategoryItem, PartyPackage, FranchiseModel } from '../types';
import { dbService, DEFAULT_STORE_SETTINGS } from '../services/db';

interface SettingsContextType {
  settings: StoreSettings;
  updateSettings: (partial: Partial<StoreSettings>) => Promise<StoreSettings>;
  categories: CategoryItem[];
  saveCategory: (category: CategoryItem) => Promise<CategoryItem>;
  deleteCategory: (id: string) => Promise<boolean>;
  reorderCategories: (orderedCategories: CategoryItem[]) => Promise<CategoryItem[]>;
  products: Product[];
  saveProduct: (product: Product) => Promise<Product>;
  deleteProduct: (id: string) => Promise<boolean>;
  reorderProducts: (orderedProducts: Product[]) => Promise<Product[]>;
  syncDefaultMenu: () => Promise<Product[]>;
  offers: StoreOffer[];
  saveOffer: (offer: StoreOffer) => StoreOffer;
  deleteOffer: (id: string) => boolean;
  outlets: Outlet[];
  saveOutlet: (outlet: Outlet) => Promise<Outlet>;
  deleteOutlet: (id: string) => Promise<boolean>;
  packages: PartyPackage[];
  savePackage: (pkg: PartyPackage) => Promise<PartyPackage>;
  deletePackage: (id: string) => Promise<boolean>;
  franchiseModels: FranchiseModel[];
  saveFranchiseModel: (model: FranchiseModel) => Promise<FranchiseModel>;
  deleteFranchiseModel: (id: string) => Promise<boolean>;
  refreshAll: () => Promise<void>;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<StoreSettings>(() => {
    try {
      return dbService.getSettings();
    } catch {
      return DEFAULT_STORE_SETTINGS;
    }
  });

  const [categories, setCategories] = useState<CategoryItem[]>(() => {
    try {
      return dbService.getCachedCategories();
    } catch {
      return [];
    }
  });
  const [products, setProducts] = useState<Product[]>(() => {
    try {
      return dbService.getCachedProducts();
    } catch {
      return [];
    }
  });
  const [offers, setOffers] = useState<StoreOffer[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [packages, setPackages] = useState<PartyPackage[]>([]);
  const [franchiseModels, setFranchiseModels] = useState<FranchiseModel[]>([]);

  const loadData = useCallback(async () => {
    try {
      // 1. Instant load from local cache
      const s = dbService.getSettings();
      setSettings(s);
      const offs = dbService.getOffers();
      setOffers(offs);
      const cachedProds = dbService.getCachedProducts();
      if (cachedProds && cachedProds.length > 0) {
        setProducts(cachedProds);
      }

      // 2. Load from Cloudflare D1
      const cats = await dbService.getCategories();
      setCategories(cats);

      const prods = await dbService.getProducts();
      setProducts(prods);

      const outs = await dbService.getOutlets();
      setOutlets(outs);

      const pkgs = await dbService.getPartyPackages();
      setPackages(pkgs);

      const fModels = await dbService.getFranchiseModels();
      setFranchiseModels(fModels);

      // 3. Sync latest settings and offers from Cloudflare D1
      const liveSettings = await dbService.fetchSettingsFromD1();
      setSettings(liveSettings);

      const liveOffers = await dbService.fetchOffersFromD1();
      setOffers(liveOffers);
    } catch (err) {
      console.error('Error loading store settings and data:', err);
    }
  }, []);

  useEffect(() => {
    loadData();

    // Listen to custom reactive events for real-time cross-tab & in-app synchronization
    const handleSettingsChange = (e: Event) => {
      const customEvent = e as CustomEvent<StoreSettings>;
      if (customEvent.detail) {
        setSettings(customEvent.detail);
      }
    };

    const handleProductsChange = (e: Event) => {
      const customEvent = e as CustomEvent<Product[]>;
      if (customEvent.detail) {
        setProducts(customEvent.detail);
      }
    };

    const handleCategoriesChange = (e: Event) => {
      const customEvent = e as CustomEvent<CategoryItem[]>;
      if (customEvent.detail) {
        setCategories(customEvent.detail);
      }
    };

    const handleOffersChange = (e: Event) => {
      const customEvent = e as CustomEvent<StoreOffer[]>;
      if (customEvent.detail) {
        setOffers(customEvent.detail);
      }
    };

    const handleOutletsChange = (e: Event) => {
      const customEvent = e as CustomEvent<Outlet[]>;
      if (customEvent.detail) {
        setOutlets(customEvent.detail);
      }
    };

    const handlePackagesChange = (e: Event) => {
      const customEvent = e as CustomEvent<PartyPackage[]>;
      if (customEvent.detail) {
        setPackages(customEvent.detail);
      }
    };

    const handleFranchiseModelsChange = (e: Event) => {
      const customEvent = e as CustomEvent<FranchiseModel[]>;
      if (customEvent.detail) {
        setFranchiseModels(customEvent.detail);
      }
    };

    window.addEventListener('mrbun-settings-changed', handleSettingsChange);
    window.addEventListener('mrbun-categories-changed', handleCategoriesChange);
    window.addEventListener('mrbun-products-changed', handleProductsChange);
    window.addEventListener('mrbun-offers-changed', handleOffersChange);
    window.addEventListener('mrbun-outlets-changed', handleOutletsChange);
    window.addEventListener('mrbun-packages-changed', handlePackagesChange);
    window.addEventListener('mrbun-franchise-models-changed', handleFranchiseModelsChange);

    return () => {
      window.removeEventListener('mrbun-settings-changed', handleSettingsChange);
      window.removeEventListener('mrbun-categories-changed', handleCategoriesChange);
      window.removeEventListener('mrbun-products-changed', handleProductsChange);
      window.removeEventListener('mrbun-offers-changed', handleOffersChange);
      window.removeEventListener('mrbun-outlets-changed', handleOutletsChange);
      window.removeEventListener('mrbun-packages-changed', handlePackagesChange);
      window.removeEventListener('mrbun-franchise-models-changed', handleFranchiseModelsChange);
    };
  }, [loadData]);

  const updateSettings = async (partial: Partial<StoreSettings>): Promise<StoreSettings> => {
    const updated = await dbService.updateSettings(partial);
    setSettings(updated);
    return updated;
  };

  const saveCategory = async (category: CategoryItem): Promise<CategoryItem> => {
    const saved = await dbService.saveCategory(category);
    const updatedCats = await dbService.getCategories();
    setCategories(updatedCats);
    return saved;
  };

  const deleteCategory = async (id: string): Promise<boolean> => {
    const res = await dbService.deleteCategory(id);
    const updatedCats = await dbService.getCategories();
    setCategories(updatedCats);
    return res;
  };

  const reorderCategories = async (orderedCategories: CategoryItem[]): Promise<CategoryItem[]> => {
    const reordered = await dbService.reorderCategories(orderedCategories);
    setCategories(reordered);
    return reordered;
  };

  const saveProduct = async (product: Product): Promise<Product> => {
    const saved = await dbService.saveProduct(product);
    const updatedProds = await dbService.getProducts();
    setProducts(updatedProds);
    return saved;
  };

  const deleteProduct = async (id: string): Promise<boolean> => {
    const res = await dbService.deleteProduct(id);
    const updatedProds = await dbService.getProducts();
    setProducts(updatedProds);
    return res;
  };

  const reorderProducts = async (orderedProducts: Product[]): Promise<Product[]> => {
    const reordered = await dbService.reorderProducts(orderedProducts);
    setProducts(reordered);
    return reordered;
  };

  const syncDefaultMenu = async (): Promise<Product[]> => {
    const synced = await dbService.syncDefaultMenuToD1();
    setProducts(synced);
    return synced;
  };

  const saveOffer = (offer: StoreOffer): StoreOffer => {
    const saved = dbService.saveOffer(offer);
    setOffers(dbService.getOffers());
    return saved;
  };

  const deleteOffer = (id: string): boolean => {
    const res = dbService.deleteOffer(id);
    setOffers(dbService.getOffers());
    return res;
  };

  const saveOutlet = async (outlet: Outlet): Promise<Outlet> => {
    const saved = await dbService.saveOutlet(outlet);
    const updatedOutlets = await dbService.getOutlets();
    setOutlets(updatedOutlets);
    return saved;
  };

  const deleteOutlet = async (id: string): Promise<boolean> => {
    const res = await dbService.deleteOutlet(id);
    const updatedOutlets = await dbService.getOutlets();
    setOutlets(updatedOutlets);
    return res;
  };

  const savePackage = async (pkg: PartyPackage): Promise<PartyPackage> => {
    const saved = await dbService.savePartyPackage(pkg);
    const updated = await dbService.getPartyPackages();
    setPackages(updated);
    return saved;
  };

  const deletePackage = async (id: string): Promise<boolean> => {
    const res = await dbService.deletePartyPackage(id);
    const updated = await dbService.getPartyPackages();
    setPackages(updated);
    return res;
  };

  const saveFranchiseModel = async (model: FranchiseModel): Promise<FranchiseModel> => {
    const saved = await dbService.saveFranchiseModel(model);
    const updated = await dbService.getFranchiseModels();
    setFranchiseModels(updated);
    return saved;
  };

  const deleteFranchiseModel = async (id: string): Promise<boolean> => {
    const res = await dbService.deleteFranchiseModel(id);
    const updated = await dbService.getFranchiseModels();
    setFranchiseModels(updated);
    return res;
  };

  return (
    <SettingsContext.Provider
      value={{
        settings,
        updateSettings,
        categories,
        saveCategory,
        deleteCategory,
        reorderCategories,
        products,
        saveProduct,
        deleteProduct,
        reorderProducts,
        syncDefaultMenu,
        offers,
        saveOffer,
        deleteOffer,
        outlets,
        saveOutlet,
        deleteOutlet,
        packages,
        savePackage,
        deletePackage,
        franchiseModels,
        saveFranchiseModel,
        deleteFranchiseModel,
        refreshAll: loadData
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
