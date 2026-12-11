// The home screen's beach deals (Thailand, Bali, Andaman). The spotlight card
// and the "Sea, sand, savings" rail both show them, so they share one request
// per launch instead of each fetching the same list.
import { holidayPackagesAPI } from '@prayana/shared-services';
import { retryOnce } from './retryOnce';

let pending: Promise<any> | null = null;

export function getBeachDeals(): Promise<any> {
  if (!pending) {
    pending = retryOnce(() =>
      holidayPackagesAPI.getValueDeals({ maxPrice: 25000, limit: 12, only: 'Thailand,Indonesia,Andaman & Nicobar Islands' }),
    ).catch((e: any) => {
      pending = null; // let the next screen visit try again
      throw e;
    });
  }
  return pending;
}
