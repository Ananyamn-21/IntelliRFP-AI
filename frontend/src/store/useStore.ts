import { create } from 'zustand';
import type { RFP, Vendor, VendorResponse, ComparisonResponse } from '../types';
import { api } from '../services/api';

interface AppState {
    // Data
    rfps: RFP[];
    vendors: Vendor[];
    responses: VendorResponse[];
    isLoading: boolean;
    isAnalyzing: boolean;
    error: string | null;

    // Draft RFP — in memory only, not yet saved to DB
    draftRFP: Partial<RFP> | null;
    setDraftRFP: (draft: Partial<RFP> | null) => void;
    confirmRFP: (rfpData: Partial<RFP>) => Promise<void>;

    // Actions
    fetchVendors: () => Promise<void>;
    createRFP: (description: string, forceCreate?: boolean) => Promise<void>;
    addVendor: (vendor: Partial<Vendor>) => Promise<void>;
    removeVendor: (id: string) => Promise<void>;
    sendRFP: (rfpId: string, vendorIds: string[]) => Promise<void>;
    fetchRFPs: () => Promise<void>;
    addResponse: (response: VendorResponse) => void;
    updateRFP: (id: string, updates: Partial<RFP>) => Promise<void>;
    updateVendor: (id: string, updates: Partial<Vendor>) => Promise<void>;

    // Current Selection (for UI)
    currentRFPId: string | null;
    setCurrentRFPId: (id: string | null) => void;
    fetchProposals: (rfpId: string) => Promise<void>;
    fetchAllProposals: () => Promise<void>;
    getComparison: (rfpId: string) => Promise<void>;
    clearError: () => void;
    comparison: ComparisonResponse | null;
    previousAnalysis: ComparisonResponse | null;   // snapshot shown as "Past Analysis"
    analysisFromCache: boolean;

    // Duplicate detection
    duplicateRFP: RFP | null;
    clearDuplicateRFP: () => void;
}

export const useStore = create<AppState>((set) => ({
    rfps: [],
    vendors: [],
    responses: [],
    isLoading: false,
    isAnalyzing: false,
    error: null,
    currentRFPId: null,
    comparison: null,
    previousAnalysis: null,
    analysisFromCache: false,
    duplicateRFP: null,
    draftRFP: null,

    setDraftRFP: (draft) => set({ draftRFP: draft }),

    fetchVendors: async () => {
        set({ isLoading: true, error: null });
        try {
            const vendors = await api.getAllVendors();
            set({ vendors: vendors || [], isLoading: false });
        } catch (error) {
            set({ error: (error as Error).message, isLoading: false });
        }
    },

    fetchRFPs: async () => {
        set({ isLoading: true, error: null });
        try {
            const rfps = await api.getAllRFPs();
            set({ rfps: rfps || [], isLoading: false });
        } catch (error) {
            // If fetch fails, don't crash the app — just show empty list
            set({ rfps: [], error: null, isLoading: false });
        }
    },

    /**
     * Generate RFP via AI — stores result as in-memory draft only.
     * Does NOT save to DB. confirmRFP() saves to DB.
     */
    createRFP: async (description: string, forceCreate: boolean = false) => {
        set({ isLoading: true, error: null, duplicateRFP: null, draftRFP: null });
        try {
            const result = await api.createRFP(description, forceCreate);

            if ('isDuplicate' in result && result.isDuplicate) {
                // Store the AI-generated draft too so user can re-use it if they want a new one
                set({
                    duplicateRFP: result.existingRFP,
                    draftRFP: result.draft as Partial<RFP>,
                    isLoading: false
                });
                return;
            }

            // Store draft in state — no DB save yet
            const draft = (result as { draft: Partial<RFP> }).draft;
            set({
                draftRFP: { ...draft, status: 'generated' as const },
                isLoading: false
            });
        } catch (error) {
            set({ error: (error as Error).message, isLoading: false });
        }
    },

    /**
     * Confirm & save the reviewed draft to the database.
     * Called when user clicks "Confirm & Select Vendors".
     */
    confirmRFP: async (rfpData: Partial<RFP>) => {
        set({ isLoading: true, error: null });
        try {
            const savedRFP = await api.confirmRFP(rfpData);
            const rfpWithStatus = { ...savedRFP, status: 'generated' as const };
            set((state) => ({
                rfps: [rfpWithStatus, ...state.rfps],
                currentRFPId: savedRFP._id,
                draftRFP: null,
                isLoading: false
            }));
        } catch (error) {
            set({ error: (error as Error).message, isLoading: false });
        }
    },

    addVendor: async (vendorData) => {
        set({ isLoading: true, error: null });
        try {
            const newVendor = await api.createVendor(vendorData);
            set((state) => ({
                vendors: [newVendor, ...state.vendors],
                isLoading: false
            }));
        } catch (error) {
            set({ error: (error as Error).message, isLoading: false });
        }
    },

    removeVendor: async (id) => {
        set({ isLoading: true, error: null });
        try {
            await api.deleteVendor(id);
            set((state) => ({
                vendors: state.vendors.filter((v) => v._id !== id),
                isLoading: false
            }));
        } catch (error) {
            set({ error: (error as Error).message, isLoading: false });
        }
    },

    sendRFP: async (rfpId: string, vendorIds: string[]) => {
        set({ isLoading: true, error: null });
        try {
            await api.sendRFP(rfpId, vendorIds);
            set((state) => ({
                rfps: state.rfps.map(r => r._id === rfpId ? { ...r, status: 'sent' } : r),
                isLoading: false
            }));
        } catch (error) {
            set({ error: (error as Error).message, isLoading: false });
        }
    },

    fetchProposals: async (rfpId: string) => {
        set({ isLoading: true, error: null });
        try {
            const responses = await api.getProposals(rfpId);
            set({ responses: responses || [], isLoading: false });
        } catch (error) {
            set({ responses: [], error: null, isLoading: false });
        }
    },

    fetchAllProposals: async () => {
        set({ isLoading: true, error: null });
        try {
            const responses = await api.getAllProposals();
            set({ responses: responses || [], isLoading: false });
        } catch (error) {
            set({ responses: [], error: (error as Error).message, isLoading: false });
        }
    },

    getComparison: async (rfpId: string) => {
        set({ isAnalyzing: true, error: null });
        try {
            const result = await api.getComparison(rfpId);
            if (!result) {
                set({ comparison: null, isAnalyzing: false });
                return;
            }
            set({
                comparison: result,
                previousAnalysis: result.previousAnalysis || null,
                analysisFromCache: result.cached === true,
                isAnalyzing: false
            });
        } catch (error) {
            set({ error: (error as Error).message, isAnalyzing: false, comparison: null });
        }
    },

    updateRFP: async (id: string, updates: Partial<RFP>) => {
        set({ isLoading: true, error: null });
        try {
            const updatedRFP = await api.updateRFP(id, updates);
            set((state) => ({
                rfps: state.rfps.map((rfp) => (rfp._id === id ? { ...rfp, ...updatedRFP, status: rfp.status } : rfp)),
                isLoading: false
            }));
        } catch (error) {
            set({ error: (error as Error).message, isLoading: false });
        }
    },

    updateVendor: async (id: string, updates: Partial<Vendor>) => {
        set({ isLoading: true, error: null });
        try {
            const updatedVendor = await api.updateVendor(id, updates);
            set((state) => ({
                vendors: state.vendors.map((v) => (v._id === id ? updatedVendor : v)),
                isLoading: false
            }));
        } catch (error) {
            set({ error: (error as Error).message, isLoading: false });
        }
    },

    addResponse: (response) => set((state) => ({ responses: [...state.responses, response] })),
    setCurrentRFPId: (id) => set({ currentRFPId: id }),
    clearError: () => set({ error: null }),
    clearDuplicateRFP: () => set({ duplicateRFP: null }),
}));
