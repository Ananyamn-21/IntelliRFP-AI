import type { RFP, Vendor, VendorResponse } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

const handleResponse = async (response: Response, defaultMessage: string) => {
    if (!response.ok) {
        try {
            const data = await response.json();
            throw new Error(data.message || data.error || defaultMessage);
        } catch (error) {
            if (error instanceof Error && error.message !== 'Unexpected end of JSON input') {
                throw error;
            }
            throw new Error(defaultMessage);
        }
    }
    return response.json();
};

export const api = {
    /**
     * Generate RFP via AI — does NOT save to DB.
     * Returns { draft } or { isDuplicate, existingRFP, draft }
     */
    createRFP: async (
        naturalLanguageDescription: string,
        forceCreate: boolean = false
    ): Promise<{ draft: Partial<RFP> } | { isDuplicate: true; existingRFP: RFP; draft: Partial<RFP> }> => {
        const response = await fetch(`${API_BASE_URL}/rfp/create`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ naturalLanguageDescription, forceCreate })
        });

        if (!response.ok) {
            const data = await response.json().catch(() => ({}));
            throw new Error(data.message || data.error || 'Failed to generate RFP. Please try again.');
        }

        const data = await response.json();

        if (data.isDuplicate) {
            return { isDuplicate: true, existingRFP: data.existingRFP, draft: data.draft };
        }

        return { draft: data.draft };
    },

    /**
     * Confirm & save the reviewed RFP to the database.
     */
    confirmRFP: async (rfpData: Partial<RFP>): Promise<RFP> => {
        const response = await fetch(`${API_BASE_URL}/rfp/confirm`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rfpData })
        });
        return handleResponse(response, 'Failed to save RFP. Please try again.');
    },

    getAllRFPs: async (): Promise<RFP[]> => {
        const response = await fetch(`${API_BASE_URL}/rfp`);
        const result = await handleResponse(response, 'Failed to fetch RFPs');
        // API returns array directly or wrapped
        return Array.isArray(result) ? result : (result.data || []);
    },

    getAllVendors: async (): Promise<Vendor[]> => {
        const response = await fetch(`${API_BASE_URL}/vendor`);
        const result = await handleResponse(response, 'Failed to fetch vendors');
        return result.data || result;
    },

    createVendor: async (vendorData: Partial<Vendor>): Promise<Vendor> => {
        const response = await fetch(`${API_BASE_URL}/vendor/add`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(vendorData)
        });
        const result = await handleResponse(response, 'Failed to create vendor');
        return result.data || result;
    },

    deleteVendor: async (id: string): Promise<void> => {
        const response = await fetch(`${API_BASE_URL}/vendor/${id}`, {
            method: 'DELETE'
        });
        await handleResponse(response, 'Failed to delete vendor');
    },

    sendRFP: async (rfpId: string, vendorIds: string[]): Promise<void> => {
        const response = await fetch(`${API_BASE_URL}/rfp/${rfpId}/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vendorIds })
        });
        await handleResponse(response, 'Failed to send RFP');
    },

    getProposals: async (rfpId: string): Promise<VendorResponse[]> => {
        const response = await fetch(`${API_BASE_URL}/proposals/${rfpId}`);
        if (response.status === 404) return [];
        return handleResponse(response, 'Failed to fetch proposals');
    },

    getAllProposals: async (): Promise<VendorResponse[]> => {
        const response = await fetch(`${API_BASE_URL}/proposals/inbox`);
        const result = await handleResponse(response, 'Failed to fetch all proposals');
        return Array.isArray(result) ? result : [];
    },

    getComparison: async (rfpId: string): Promise<any> => {
        const response = await fetch(`${API_BASE_URL}/proposals/${rfpId}/comparison`);
        if (response.status === 404) return null;
        return handleResponse(response, 'Failed to fetch comparison');
    },

    updateRFP: async (id: string, updates: Partial<RFP>): Promise<RFP> => {
        const response = await fetch(`${API_BASE_URL}/rfp/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updates)
        });
        const result = await handleResponse(response, 'Failed to update RFP');
        return result.data || result;
    },

    updateVendor: async (id: string, updates: Partial<Vendor>): Promise<Vendor> => {
        const response = await fetch(`${API_BASE_URL}/vendor/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updates)
        });
        const result = await handleResponse(response, 'Failed to update vendor');
        return result.data || result;
    }
};
