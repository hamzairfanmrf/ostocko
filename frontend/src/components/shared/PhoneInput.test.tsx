import { describe, it, expect, jest } from '@jest/globals';
import '@testing-library/jest-dom/jest-globals';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PhoneInput, isValidPhone } from './PhoneInput';

describe('isValidPhone', () => {
  it('requires an international number when no country code is given', () => {
    expect(isValidPhone('+919820098200')).toBe(true);
    expect(isValidPhone('9820098200')).toBe(false);
    expect(isValidPhone('')).toBe(false);
  });

  it('accepts national and international formats for a country', () => {
    expect(isValidPhone('9820098200', 'IN')).toBe(true);
    expect(isValidPhone('+919820098200', 'IN')).toBe(true);
  });

  it('rejects a number belonging to a different country', () => {
    expect(isValidPhone('+919820098200', 'US')).toBe(false);
  });
});

describe('PhoneInput', () => {
  it('renders the calling code for the selected country', () => {
    render(<PhoneInput country="US" />);
    const trigger = screen.getByRole('button', { name: 'Country' });
    expect(trigger).toHaveTextContent('+1');
    expect(screen.getByLabelText('Phone number')).toBeInTheDocument();
  });

  it('switches country and updates the calling code prefix', async () => {
    const user = userEvent.setup();
    const onCountryChange = jest.fn();
    render(<PhoneInput country="US" onCountryChange={onCountryChange} />);

    await user.click(screen.getByRole('button', { name: 'Country' }));
    // The list renders lazily (first page only), so search like a user would.
    await user.type(await screen.findByPlaceholderText('Search country...'), 'India');
    const indiaOption = await screen.findByRole('button', { name: /^India/ });
    await user.click(indiaOption);

    expect(onCountryChange).toHaveBeenCalledWith('IN');
    const trigger = screen.getByRole('button', { name: 'Country' });
    expect(trigger).toHaveTextContent('+91');
    expect(screen.getByLabelText('Phone number')).toHaveValue('');
  });

  it('emits the normalized E.164 value for a valid national input', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<PhoneInput country="IN" onChange={onChange} />);

    await user.type(screen.getByLabelText('Phone number'), '9820098200');

    expect(onChange).toHaveBeenLastCalledWith('+919820098200');
    expect(
      screen.queryByText('Please enter a valid phone number'),
    ).not.toBeInTheDocument();
  });

  it('emits the normalized E.164 value for a valid international input', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<PhoneInput country="IN" onChange={onChange} />);

    await user.type(screen.getByLabelText('Phone number'), '+91 98200 98200');

    expect(onChange).toHaveBeenLastCalledWith('+919820098200');
  });

  it('rejects a number for the wrong country and surfaces an inline error', async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<PhoneInput country="US" onChange={onChange} />);

    await user.type(screen.getByLabelText('Phone number'), '+919820098200');

    expect(
      screen.getByText('Please enter a valid phone number'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Phone number')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('treats an empty input as valid (field is optional)', async () => {
    const onChange = jest.fn();
    render(<PhoneInput country="US" onChange={onChange} />);

    const input = screen.getByLabelText('Phone number');
    fireEvent.blur(input);

    expect(
      screen.queryByText('Please enter a valid phone number'),
    ).not.toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'false');
  });

  it('pins default countries to the top of the list', async () => {
    const user = userEvent.setup();
    render(<PhoneInput country="US" defaultCountries={['AE', 'IN', 'US']} />);

    await user.click(screen.getByRole('button', { name: 'Country' }));
    const buttons = await screen.findAllByRole('button');
    const labels = buttons
      .map((b) => b.textContent ?? '')
      .filter((t) => /United|India/.test(t));
    expect(labels[0]).toContain('United Arab Emirates');
    expect(labels[1]).toContain('India');
    expect(labels[2]).toContain('United States');
  });

  it('searches countries by calling code', async () => {
    const user = userEvent.setup();
    render(<PhoneInput country="US" />);

    await user.click(screen.getByRole('button', { name: 'Country' }));
    const searchInput = await screen.findByPlaceholderText('Search country...');
    await user.type(searchInput, '91');

    expect(await screen.findByRole('button', { name: /India/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /United States/ })).not.toBeInTheDocument();
  });

  it('searches countries by name', async () => {
    const user = userEvent.setup();
    render(<PhoneInput country="US" />);

    await user.click(screen.getByRole('button', { name: 'Country' }));
    const searchInput = await screen.findByPlaceholderText('Search country...');
    await user.type(searchInput, 'United Arab');

    expect(await screen.findByRole('button', { name: /United Arab Emirates/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /India/ })).not.toBeInTheDocument();
  });

  it('surfaces a form-level error passed via the error prop', () => {
    render(<PhoneInput country="US" error="Phone number is required" />);
    expect(screen.getByText('Phone number is required')).toBeInTheDocument();
  });
});