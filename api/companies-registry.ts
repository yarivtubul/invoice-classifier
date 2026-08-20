// Import fetch explicitly to ensure it works in Vercel Serverless environment
import fetch from 'node-fetch';
import type { NextApiRequest, NextApiResponse } from 'next';

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // Allow only GET requests
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { vatId } = req.query;

  if (!vatId || typeof vatId !== 'string') {
    return res.status(400).json({ success: false, message: 'VAT ID is required' });
  }

  try {
    // Clean VAT ID
    const cleanVatId = vatId.replace(/[-\s]/g, '');
    
    console.log(`🔍 Looking up VAT ID: ${cleanVatId}`);

    // Call Israeli Companies Registry API using node-fetch
    const apiUrl = `https://data.gov.il/api/3/action/datastore_search?resource_id=5d7adc01-84b9-4df9-b5a8-2c2063339f54&filters={"id":"${cleanVatId}"}`;
    
    // @ts-ignore - node-fetch returns a Promise that matches the expected type
    const response = await fetch(apiUrl);
    
    if (!response.ok) {
      throw new Error(`API responded with status: ${response.status}`);
    }

    const data = await response.json();

    if (data.result && data.result.records && data.result.records.length > 0) {
      const company = data.result.records[0];
      return res.status(200).json({
        success: true,
        data: {
          name: company.name || '',
          businessActivity: company.business_activity || '',
          status: company.status || 'active',
          registrationDate: company.registration_date || ''
        }
      });
    } else {
      return res.status(404).json({
        success: false,
        message: 'Company not found in registry'
      });
    }
  } catch (error: any) {
    console.error('Companies Registry API error:', error.message);
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server error'
    });
  }
}
