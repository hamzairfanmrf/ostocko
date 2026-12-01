describe('CurrentUser', () => {
  it('is defined and is a decorator function', () => {
    const { CurrentUser } = jest.requireActual('./current-user.decorator');
    expect(CurrentUser).toBeDefined();
    expect(typeof CurrentUser).toBe('function');
  });
});
